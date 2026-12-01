/*
 * SPDX-FileCopyrightText: Copyright (c) 2025-2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
 * SPDX-License-Identifier: Apache-2.0
 *
 * SlimeClusterMap — the system overview of the Slime tutorial: who runs each
 * part, where it runs on a Kubernetes cluster, how rollouts, engine control,
 * and weights move between the parts, and what the overlapping terms mean.
 *
 * It merges the static system-design diagram from the Slime docs review into
 * the cluster map. The rows are the places things run: the control plane, a
 * CPU node, a GPU node, and the shared volume. The columns are the owners:
 * KubeRay and Slime on the left, Dynamo on the right. Every Pod, process, and
 * object is colored by its owner, and the data and control paths are drawn
 * with labels, so the overview needs no clicks.
 *
 * The buttons above the diagram select a term (Pod, RayJob, and so on) or a
 * flow (Rollouts, Weight sync). A selection keeps what it covers in focus and
 * blurs and darkens the rest, then plays its path step by step: each step's
 * arrows draw in order while a labeled packet travels along them, and objects
 * and Pods appear or disappear when the step creates or deletes them. The
 * step list below the diagram follows the playback. Hovering, focusing, or
 * clicking a step stops playback and isolates that step, with its packets
 * looping. Readers who prefer reduced motion get every step drawn at once
 * and no packets.
 *
 * Its Pods follow the Slime tutorial pages: one frontend and two SGLang
 * worker Pods from the DGD, and a head-only Ray cluster plus the submitter
 * from the RayJob. Keep them in step with the tutorial.
 *
 * WHY "use client": it keeps the selection, the playback position, and the
 * tooltip position, and runs the playback timer. Only effects and event
 * handlers touch window, so the server renders the overview with nothing
 * selected.
 *
 * The CSS lives in SlimeClusterMapStyles.tsx, where check_style_components.py
 * guards it. The page-usage example is in README.md.
 */
"use client";

import { type CSSProperties, type ReactNode, useEffect, useId, useRef, useState } from "react";

import { SlimeClusterMapStyles } from "./SlimeClusterMapStyles";

type SelId =
  | "cluster"
  | "control"
  | "node"
  | "pod"
  | "operator"
  | "pvc"
  | "dgd"
  | "rayjob"
  | "raycluster"
  | "rayjobscript"
  | "rollouts"
  | "weights";
type GroupId = "kubernetes" | "dynamo" | "ray" | "flows";
type Lens = "blue" | "green" | "violet" | "amber";
type Owner = "dynamo" | "slime" | "kuberay" | "kubernetes";
type Pt = readonly [number, number];

/** Time on each step while a path plays. */
const STEP_MS = 2400;
/** Time for a packet to travel one arrow, which is also how long the arrow takes to draw. */
const TRAVEL_S = 1.1;

type Proc = {
  id: string;
  name: string;
  on: "CPU" | "GPU";
  owner: Owner;
  role?: "training" | "inference";
  /** What the process does, right-aligned in the row. */
  note?: string;
};

type Pod = {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
  owner: Owner;
  name: string;
  /** Shown as the box's native tooltip. */
  detail: string;
  procs: readonly Proc[];
};

/**
 * Row 1 is the CPU node and row 2 the GPU node. KubeRay's Pods sit on the
 * left and Dynamo's on the right, so the frontend is above the engines it
 * routes to, and each operator is above the Pods it manages.
 */
const PODS: readonly Pod[] = [
  {
    id: "submitter",
    x: 38,
    y: 208,
    w: 138,
    h: 46,
    owner: "kuberay",
    name: "submitter",
    detail:
      "A Kubernetes Job that KubeRay starts once Ray is ready. Runs ray job submit and streams the driver log. Requests no GPU.",
    procs: [{ id: "proc-submit", name: "ray job submit", on: "CPU", owner: "kuberay" }],
  },
  {
    id: "op-kuberay",
    x: 210,
    y: 208,
    w: 138,
    h: 46,
    owner: "kuberay",
    name: "kuberay-operator",
    detail:
      "Installed once per cluster by the kuberay-operator Helm chart. Watches RayJobs and RayClusters. Requests no GPU, so it can run on any node.",
    procs: [{ id: "proc-op-kuberay", name: "operator", on: "CPU", owner: "kuberay" }],
  },
  {
    id: "frontend",
    x: 470,
    y: 208,
    w: 180,
    h: 46,
    owner: "dynamo",
    name: "frontend",
    detail: "dynamo-frontend image. Serves rollout requests on port 8000. Requests no GPU, so it can run on any node.",
    procs: [{ id: "proc-frontend", name: "Dynamo frontend", on: "CPU", owner: "dynamo" }],
  },
  {
    id: "op-dynamo",
    x: 684,
    y: 208,
    w: 138,
    h: 46,
    owner: "dynamo",
    name: "dynamo-operator",
    detail:
      "Installed once per cluster by the dynamo-platform Helm chart. Watches DynamoGraphDeployments. Requests no GPU, so it can run on any node.",
    procs: [{ id: "proc-op-dynamo", name: "operator", on: "CPU", owner: "dynamo" }],
  },
  {
    id: "head",
    x: 38,
    y: 336,
    w: 310,
    h: 102,
    owner: "kuberay",
    name: "Ray head",
    detail: "Slime image. Requests 1 GPU, 16 CPUs, and 200 GiB of memory, and mounts /data.",
    procs: [
      { id: "proc-slime", name: "Slime driver", on: "CPU", owner: "slime", note: "drives the GRPO loop" },
      {
        id: "proc-megatron",
        name: "Megatron-LM",
        on: "GPU",
        owner: "slime",
        role: "training",
        note: "trains the policy",
      },
      { id: "proc-ray", name: "Ray runtime", on: "CPU", owner: "kuberay", note: "dashboard, Jobs API" },
    ],
  },
  {
    id: "w0",
    x: 478,
    y: 336,
    w: 160,
    h: 76,
    owner: "dynamo",
    name: "worker-0",
    detail: "sglang-runtime image. Requests 1 GPU, serves the SGLang API on port 30000, and mounts /data.",
    procs: [
      { id: "proc-sglang0", name: "SGLang engine", on: "GPU", owner: "dynamo", role: "inference" },
      { id: "proc-sidecar0", name: "Dynamo sidecar", on: "CPU", owner: "dynamo" },
    ],
  },
  {
    id: "w1",
    x: 662,
    y: 336,
    w: 160,
    h: 76,
    owner: "dynamo",
    name: "worker-1",
    detail: "sglang-runtime image. Requests 1 GPU, serves the SGLang API on port 30000, and mounts /data.",
    procs: [
      { id: "proc-sglang1", name: "SGLang engine", on: "GPU", owner: "dynamo", role: "inference" },
      { id: "proc-sidecar1", name: "Dynamo sidecar", on: "CPU", owner: "dynamo" },
    ],
  },
];

const POD_IDS = PODS.map((pod) => pod.id);

/** The objects in the API server that the terms refer to, each above the operator that watches it. */
const OBJECTS: ReadonlyArray<{ id: string; text: string; cx: number; owner: Owner; title: string }> = [
  { id: "obj-rayjob", text: "RayJob", cx: 254, owner: "kuberay", title: "The RayJob, from Train." },
  {
    id: "obj-raycluster",
    text: "RayCluster",
    cx: 326,
    owner: "kuberay",
    title: "The RayCluster that KubeRay creates from the RayJob.",
  },
  {
    id: "obj-pvc",
    text: "PVC",
    cx: 519,
    owner: "kubernetes",
    title: "The slime-data PersistentVolumeClaim, from Installation.",
  },
  {
    id: "obj-dgd",
    text: "DGD",
    cx: 720,
    owner: "dynamo",
    title: "The slime-sglang DynamoGraphDeployment, from Serve Inference.",
  },
];

/** The volume's directories. The checkpoint chip only appears while Weight sync plays. */
const FILES: ReadonlyArray<{ id: string; text: string }> = [
  { id: "file-models", text: "models/Qwen3-0.6B/" },
  { id: "file-datasets", text: "datasets/gsm8k/" },
  { id: "file-weights", text: "weight-updates/" },
  { id: "file-ckpt", text: "weight_v000002/" },
];

/** GPU slots on the GPU node: the trainer's, the two engines', and the free ones. */
const GPU_SLOTS = ["training", "inference", "inference", "free", "free", "free", "free", "free"] as const;

type ArrowId =
  | "entry"
  | "watchDgd"
  | "createDgd"
  | "watchRayJob"
  | "createRayCluster"
  | "schedCpuNode"
  | "schedGpuNode"
  | "schedHead"
  | "schedFrontend"
  | "schedW0"
  | "schedW1"
  | "schedOpK"
  | "schedOpD"
  | "anyNode"
  | "rayWorker"
  | "submit"
  | "rollouts"
  | "route0"
  | "route1"
  | "control"
  | "write"
  | "load0"
  | "load1"
  | "mountHead"
  | "mountW0"
  | "mountW1"
  | "mgSubmitter"
  | "mgHead"
  | "mgFrontend"
  | "mgWorkers";

type ArrowSpec = { points: readonly Pt[]; both?: boolean; dashed?: boolean };

/**
 * Every arrow, as a polyline. The scheduler's arrows drop through the gap
 * between the submitter and the KubeRay operator, and run along the channel
 * between the two nodes. Rollouts and engine control leave the Slime driver's
 * row and cross the gutter between the two owners' columns.
 */
const ARROWS: Record<ArrowId, ArrowSpec> = {
  entry: { points: [[519, 30], [519, 96]] },
  watchRayJob: { points: [[254, 144], [254, 208]] },
  createRayCluster: { points: [[326, 208], [326, 144]] },
  watchDgd: { points: [[720, 144], [720, 208]] },
  createDgd: { points: [[790, 208], [790, 144]] },
  schedCpuNode: { points: [[193, 144], [193, 182]] },
  schedGpuNode: { points: [[193, 144], [193, 300]] },
  schedHead: { points: [[193, 144], [193, 336]] },
  schedFrontend: { points: [[140, 144], [140, 166], [560, 166], [560, 208]] },
  schedW0: { points: [[193, 144], [193, 284], [530, 284], [530, 336]] },
  schedW1: { points: [[193, 144], [193, 284], [700, 284], [700, 336]] },
  schedOpK: { points: [[176, 144], [176, 166], [224, 166], [224, 208]] },
  schedOpD: { points: [[176, 144], [176, 166], [810, 166], [810, 208]] },
  anyNode: { points: [[490, 254], [490, 318], [412, 318], [412, 350]], dashed: true },
  rayWorker: { points: [[338, 336], [338, 326], [412, 326], [412, 350]], dashed: true },
  submit: { points: [[140, 254], [140, 336]] },
  rollouts: { points: [[348, 360], [409, 360], [409, 231], [470, 231]], both: true },
  route0: { points: [[560, 254], [560, 336]] },
  route1: { points: [[560, 254], [560, 292], [720, 292], [720, 336]] },
  control: { points: [[348, 372], [470, 372]], dashed: true },
  write: { points: [[330, 438], [330, 482]] },
  load0: { points: [[558, 482], [558, 412]] },
  load1: { points: [[742, 482], [742, 412]] },
  mountHead: { points: [[120, 438], [120, 482]] },
  mountW0: { points: [[610, 412], [610, 482]] },
  mountW1: { points: [[794, 412], [794, 482]] },
  mgSubmitter: { points: [[210, 231], [176, 231]], dashed: true },
  mgHead: { points: [[300, 254], [300, 336]], dashed: true },
  mgFrontend: { points: [[684, 231], [650, 231]], dashed: true },
  mgWorkers: { points: [[800, 254], [800, 328]], dashed: true },
};

const HEAD_LENGTH = 9;
const HEAD_HALF_WIDTH = 4.5;

const round2 = (value: number) => Math.round(value * 100) / 100;

/** The point `distance` along the line from `from` toward `to`. */
function towards(from: Pt, to: Pt, distance: number): Pt {
  const dx = to[0] - from[0];
  const dy = to[1] - from[1];
  const length = Math.hypot(dx, dy) || 1;
  return [from[0] + (dx / length) * distance, from[1] + (dy / length) * distance];
}

function headPoints(tip: Pt, from: Pt): string {
  const [baseX, baseY] = towards(tip, from, HEAD_LENGTH);
  const dx = tip[0] - from[0];
  const dy = tip[1] - from[1];
  const length = Math.hypot(dx, dy) || 1;
  const nx = (-dy / length) * HEAD_HALF_WIDTH;
  const ny = (dx / length) * HEAD_HALF_WIDTH;
  const corners: Pt[] = [tip, [baseX + nx, baseY + ny], [baseX - nx, baseY - ny]];
  return corners.map(([x, y]) => `${round2(x)},${round2(y)}`).join(" ");
}

/** A polyline with rounded corners. */
function linePath(points: readonly Pt[], radius = 7): string {
  const at = (point: Pt) => `${round2(point[0])} ${round2(point[1])}`;
  let d = `M${at(points[0])}`;
  for (let index = 1; index < points.length - 1; index += 1) {
    const corner = points[index];
    const before = points[index - 1];
    const after = points[index + 1];
    const inLength = Math.hypot(corner[0] - before[0], corner[1] - before[1]);
    const outLength = Math.hypot(after[0] - corner[0], after[1] - corner[1]);
    const r = Math.min(radius, inLength / 2, outLength / 2);
    d += ` L${at(towards(corner, before, r))} Q${at(corner)} ${at(towards(corner, after, r))}`;
  }
  return `${d} L${at(points[points.length - 1])}`;
}

/** The arrow's line, stopped short of each arrowhead, the arrowheads, and the full path for packets. */
function drawArrow(spec: ArrowSpec): { d: string; heads: string[]; motion: string } {
  const points: Pt[] = [...spec.points];
  const last = points.length - 1;
  const heads = [headPoints(spec.points[last], spec.points[last - 1])];
  points[last] = towards(spec.points[last], spec.points[last - 1], HEAD_LENGTH - 1);
  if (spec.both) {
    heads.push(headPoints(spec.points[0], spec.points[1]));
    points[0] = towards(spec.points[0], spec.points[1], HEAD_LENGTH - 1);
  }
  return { d: linePath(points), heads, motion: linePath(spec.points) };
}

const DRAWN = Object.fromEntries(
  (Object.keys(ARROWS) as ArrowId[]).map((id) => [id, drawArrow(ARROWS[id])]),
) as Record<ArrowId, { d: string; heads: string[]; motion: string }>;

type Tone = "green" | "amber" | "violet" | "gray";

/**
 * The paths that the overview always shows, after the system-design diagram:
 * solid for data, dashed for control. Each takes the color of the side that
 * acts: Dynamo serves and loads, Slime writes and controls, KubeRay submits.
 */
const FLOW_LINES: ReadonlyArray<{ id: ArrowId; tone: Tone; kind: "data" | "control" | "manage" }> = [
  { id: "entry", tone: "gray", kind: "control" },
  { id: "mgSubmitter", tone: "violet", kind: "manage" },
  { id: "mgHead", tone: "violet", kind: "manage" },
  { id: "mgFrontend", tone: "green", kind: "manage" },
  { id: "mgWorkers", tone: "green", kind: "manage" },
  { id: "submit", tone: "violet", kind: "data" },
  { id: "rollouts", tone: "green", kind: "data" },
  { id: "route0", tone: "green", kind: "data" },
  { id: "route1", tone: "green", kind: "data" },
  { id: "control", tone: "amber", kind: "control" },
  { id: "write", tone: "amber", kind: "data" },
  { id: "load0", tone: "green", kind: "data" },
  { id: "load1", tone: "green", kind: "data" },
];

type Label = { text: string; x: number; y: number; anchor?: "start" | "middle" | "end" };

const FLOW_LABELS: ReadonlyArray<Label & { tone: Tone }> = [
  { text: "submit :8265", x: 132, y: 290, anchor: "end", tone: "violet" },
  { text: "manages", x: 308, y: 290, tone: "violet" },
  { text: "rollouts :8000", x: 417, y: 290, tone: "green" },
  { text: "manages", x: 792, y: 290, anchor: "end", tone: "green" },
  { text: "control :30000", x: 356, y: 390, tone: "amber" },
  { text: "write weights", x: 322, y: 472, anchor: "end", tone: "amber" },
  { text: "load weights", x: 650, y: 472, anchor: "middle", tone: "green" },
];

type GhostId = "frontend" | "rayworker";

/** Dashed Pods that show where a Pod could also go. They aren't in the tutorial. */
const GHOSTS: Record<GhostId, { name: string; on: "CPU" | "GPU"; note: string }> = {
  frontend: { name: "frontend Pod", on: "CPU", note: "can run here" },
  rayworker: { name: "Ray worker Pod", on: "GPU", note: "bigger runs" },
};

const GHOST_BOX = { x: 352, y: 350, w: 114, h: 46 };

type Packet = { arrow: ArrowId; label?: string; reverse?: boolean };

type Step = {
  text: ReactNode;
  arrows?: readonly ArrowId[];
  /** What travels along the arrows. Without it, an unlabeled dot travels along each arrow. */
  packets?: readonly Packet[];
  /** Elements that don't exist before this step. They appear when the packets arrive. */
  creates?: readonly string[];
  /** Create at the start of the step instead, for an element that the step's packet leaves from. */
  createsFirst?: boolean;
  /** Elements that this step deletes. */
  deletes?: readonly string[];
  /** Elements that the packets reach. They pulse on arrival and stay in focus. */
  lights?: readonly string[];
  /** Where the step's number sits in the diagram. */
  badge: Pt;
  /** More copies of the number, for a step whose arrows are apart. */
  also?: readonly Pt[];
  label?: Label;
  ghost?: GhostId;
};

type Selection = {
  id: SelId;
  group: GroupId;
  lens: Lens;
  label: string;
  /** The short definition, in the tooltip and at the top of the panel. */
  tip: string;
  /** More context, in the panel only. */
  more?: ReactNode;
  lit: readonly string[];
  /** Kept in focus although not lit, because the path uses them. */
  keep?: readonly string[];
  /** Blur and darken every other part. */
  dim: boolean;
  steps?: readonly Step[];
};

const ENTRY_BADGE: Pt = [519, 54];
const entryLabel = (text: string): Label => ({ text, x: 531, y: 58 });
const NODES_AND_CONTROL = ["control", "node-cpu", "node-gpu"];

const SELECTIONS: readonly Selection[] = [
  {
    id: "cluster",
    group: "kubernetes",
    lens: "blue",
    label: "Cluster",
    tip: "All the machines, called nodes, that one Kubernetes control plane manages. The whole tutorial runs in one cluster.",
    lit: ["frame"],
    dim: false,
    steps: [
      {
        text: "You reach the cluster only through its API server: kubectl apply and helm install both send objects there.",
        arrows: ["entry"],
        packets: [{ arrow: "entry", label: "objects" }],
        lights: ["control"],
        badge: ENTRY_BADGE,
        label: entryLabel("kubectl · helm"),
      },
    ],
  },
  {
    id: "control",
    group: "kubernetes",
    lens: "blue",
    label: "Control plane",
    tip: "The part of Kubernetes that stores every object and decides where each Pod runs: the API server, the scheduler, and the built-in controllers. The tutorial's Pods don't run on it.",
    more: (
      <>
        On AKS, EKS, and GKE, the cloud provider runs the control plane, so <code>kubectl get nodes</code> doesn&apos;t
        list it. A self-managed cluster runs it on control-plane nodes, with a taint that keeps other Pods off them.
      </>
    ),
    lit: ["control"],
    dim: false,
    steps: [
      {
        text: "kubectl and Helm send each object to the API server, which stores it.",
        arrows: ["entry"],
        packets: [{ arrow: "entry", label: "objects" }],
        badge: ENTRY_BADGE,
        label: entryLabel("kubectl · helm"),
      },
      {
        text: "For each new Pod, the scheduler picks a node with room for the CPU, memory, and GPUs that the Pod requests.",
        arrows: ["schedCpuNode", "schedGpuNode"],
        packets: [
          { arrow: "schedCpuNode", label: "Pod" },
          { arrow: "schedGpuNode", label: "Pod" },
        ],
        lights: ["node-cpu", "node-gpu"],
        badge: [193, 166],
        label: { text: "assigns each Pod a node", x: 205, y: 170 },
      },
      {
        text: "The kubelet, an agent on every node, starts the containers of each Pod assigned to its node.",
        lights: POD_IDS,
        badge: [112, 196],
        also: [[112, 314]],
      },
    ],
  },
  {
    id: "node",
    group: "kubernetes",
    lens: "blue",
    label: "Node",
    tip: "One machine in the cluster, usually a VM. A GPU node has GPUs; a CPU node has none.",
    lit: ["node-cpu", "node-gpu"],
    dim: false,
    steps: [
      {
        text: "The scheduler puts each Pod that requests a GPU, here the Ray head and both workers, on a node with a free GPU.",
        arrows: ["schedGpuNode"],
        packets: [{ arrow: "schedGpuNode", label: "GPU Pods" }],
        lights: ["head", "w0", "w1"],
        badge: [193, 290],
        label: { text: "Pods that need a GPU", x: 205, y: 294 },
      },
      {
        text: "Pods that request no GPU, such as the frontend and the operators, fit on any node with enough CPU and memory.",
        arrows: ["schedCpuNode"],
        packets: [{ arrow: "schedCpuNode", label: "CPU Pods" }],
        lights: ["submitter", "op-kuberay", "frontend", "op-dynamo"],
        badge: [193, 166],
        label: { text: "Pods without GPUs", x: 205, y: 170 },
      },
      {
        text: "That includes a GPU node, unless the GPU nodes have a taint that these Pods don't tolerate. Clusters often taint their GPU nodes, or add a small CPU node pool, to keep the GPUs free for the Pods that need them.",
        arrows: ["anyNode"],
        badge: [490, 290],
        label: { text: "or on a GPU node", x: 502, y: 294 },
        ghost: "frontend",
      },
    ],
  },
  {
    id: "pod",
    group: "kubernetes",
    lens: "blue",
    label: "Pod",
    tip: "The smallest thing that Kubernetes runs: one or more containers that share a node and a network address. Each named box here is a Pod.",
    more: "Each row inside a Pod is a process, marked CPU or GPU. A Pod that requests a GPU gets that GPU to itself.",
    lit: POD_IDS,
    dim: false,
  },
  {
    id: "operator",
    group: "kubernetes",
    lens: "blue",
    label: "Operator",
    tip: "A program, running in an ordinary Pod, that watches for one kind of object and creates what the object describes. The Dynamo operator handles DGDs, and KubeRay handles RayJobs and RayClusters.",
    lit: ["op-dynamo", "op-kuberay"],
    keep: ["control", "node-cpu", "obj-dgd", "obj-rayjob", "obj-raycluster"],
    dim: true,
    steps: [
      {
        text: "helm install sends each operator's Deployment and custom resource definitions to the API server, once per cluster.",
        arrows: ["entry"],
        packets: [{ arrow: "entry", label: "charts" }],
        badge: ENTRY_BADGE,
        label: entryLabel("helm install"),
      },
      {
        text: "The scheduler places the operator Pods on any node with room, like other Pods. They don't run on the control plane: an operator is cluster-wide because it watches every namespace, not because of where it runs.",
        arrows: ["schedOpK", "schedOpD"],
        creates: ["op-kuberay", "op-dynamo"],
        badge: [470, 166],
        label: { text: "places the operator Pods", x: 482, y: 161 },
      },
      {
        text: "Each operator watches the API server for its kinds of object.",
        arrows: ["watchRayJob", "watchDgd"],
        badge: [254, 190],
        also: [[720, 190]],
        label: { text: "watch", x: 266, y: 194 },
      },
      {
        text: "When one appears or changes, the operator creates or updates the objects that it describes, also through the API server.",
        arrows: ["createRayCluster", "createDgd"],
        badge: [326, 190],
        also: [[790, 190]],
        label: { text: "create", x: 338, y: 194 },
      },
    ],
  },
  {
    id: "pvc",
    group: "kubernetes",
    lens: "blue",
    label: "PVC",
    tip: "A PersistentVolumeClaim, a request for storage that Pods can mount. This one is ReadWriteMany, so Pods on different nodes can mount it at the same time.",
    lit: ["obj-pvc", "volume"],
    keep: ["control", "node-gpu", "head", "w0", "w1"],
    dim: true,
    steps: [
      {
        text: "You apply the slime-data claim in Installation.",
        arrows: ["entry"],
        packets: [{ arrow: "entry", label: "PVC" }],
        creates: ["obj-pvc"],
        badge: ENTRY_BADGE,
        label: entryLabel("kubectl apply"),
      },
      {
        text: "The StorageClass's provisioner creates a volume for the claim. The setup Job then fills it with the model and the dataset, and exits.",
        creates: ["volume", "file-models", "file-datasets", "file-weights"],
        createsFirst: true,
        badge: [24, 482],
      },
      {
        text: "The Ray head and both workers mount it at /data. Slime writes each weight update there, and the engines read it.",
        arrows: ["mountHead", "mountW0", "mountW1"],
        badge: [610, 466],
        also: [
          [120, 466],
          [794, 466],
        ],
        label: { text: "mount /data", x: 622, y: 470 },
      },
    ],
  },
  {
    id: "dgd",
    group: "dynamo",
    lens: "green",
    label: "DynamoGraphDeployment",
    tip: "Dynamo's object for an inference deployment, here one frontend and two SGLang workers. The Dynamo operator keeps their Pods running until you delete it.",
    lit: ["obj-dgd", "op-dynamo", "frontend", "w0", "w1"],
    keep: [...NODES_AND_CONTROL, "volume"],
    dim: true,
    steps: [
      {
        text: "kubectl apply sends the DGD to the API server, which stores it.",
        arrows: ["entry"],
        packets: [{ arrow: "entry", label: "DGD" }],
        creates: ["obj-dgd"],
        badge: ENTRY_BADGE,
        label: entryLabel("kubectl apply"),
      },
      {
        text: "The Dynamo operator sees the new DGD.",
        arrows: ["watchDgd"],
        packets: [{ arrow: "watchDgd", label: "DGD" }],
        lights: ["op-dynamo"],
        badge: [720, 168],
        label: { text: "watches", x: 708, y: 172, anchor: "end" },
      },
      {
        text: "It creates a Pod for each component, the frontend, worker-0, and worker-1, through objects such as Deployments, plus their Services.",
        arrows: ["createDgd"],
        packets: [{ arrow: "createDgd", label: "3 Pods" }],
        badge: [790, 168],
        label: { text: "creates", x: 778, y: 172, anchor: "end" },
      },
      {
        text: "The scheduler puts each worker on a node with a free GPU, and the frontend on any node with room.",
        arrows: ["schedFrontend", "schedW0", "schedW1"],
        packets: [
          { arrow: "schedFrontend", label: "frontend" },
          { arrow: "schedW0", label: "worker-0" },
          { arrow: "schedW1", label: "worker-1" },
        ],
        creates: ["frontend", "w0", "w1"],
        badge: [193, 231],
        also: [[350, 166]],
        label: { text: "assigns nodes", x: 360, y: 279 },
      },
      {
        text: "Each worker mounts the shared volume and loads the model from /data.",
        arrows: ["load0", "load1"],
        packets: [
          { arrow: "load0", label: "model" },
          { arrow: "load1", label: "model" },
        ],
        lights: ["proc-sglang0", "proc-sglang1"],
        badge: [558, 466],
        also: [[742, 466]],
        label: { text: "loads the model", x: 570, y: 470 },
      },
    ],
  },
  {
    id: "rayjob",
    group: "ray",
    lens: "violet",
    label: "RayJob",
    tip: "KubeRay's object for one run: the Ray cluster to create, the command to run on it, and what to do when the command ends.",
    lit: ["obj-rayjob", "obj-raycluster", "op-kuberay", "head", "submitter"],
    keep: NODES_AND_CONTROL,
    dim: true,
    steps: [
      {
        text: "kubectl apply sends the RayJob to the API server.",
        arrows: ["entry"],
        packets: [{ arrow: "entry", label: "RayJob" }],
        creates: ["obj-rayjob"],
        badge: ENTRY_BADGE,
        label: entryLabel("kubectl apply"),
      },
      {
        text: "The KubeRay operator sees the new RayJob.",
        arrows: ["watchRayJob"],
        packets: [{ arrow: "watchRayJob", label: "RayJob" }],
        lights: ["op-kuberay"],
        badge: [254, 168],
        label: { text: "watches", x: 266, y: 172 },
      },
      {
        text: "It creates a RayCluster from the RayJob's spec, and then the RayCluster's head Pod.",
        arrows: ["createRayCluster"],
        packets: [{ arrow: "createRayCluster", label: "RayCluster" }],
        creates: ["obj-raycluster"],
        badge: [326, 168],
        label: { text: "creates RayCluster", x: 338, y: 172 },
      },
      {
        text: "The scheduler puts the head Pod on a node with a free GPU, and Ray starts in it.",
        arrows: ["schedHead"],
        packets: [{ arrow: "schedHead", label: "head Pod" }],
        creates: ["head"],
        badge: [193, 290],
        label: { text: "assigns a GPU node", x: 205, y: 294 },
      },
      {
        text: "When Ray is ready, KubeRay starts the submitter, a Kubernetes Job whose Pod submits Slime's training script to the head and streams its log.",
        arrows: ["submit"],
        packets: [{ arrow: "submit", label: "train.py" }],
        creates: ["submitter"],
        createsFirst: true,
        badge: [140, 290],
        label: { text: "ray job submit", x: 132, y: 280, anchor: "end" },
      },
      {
        text: "60 seconds after the job ends, KubeRay deletes the RayCluster and its head Pod. The RayJob keeps the job's status, and the submitter Pod keeps the driver log. The DGD's Pods keep serving.",
        deletes: ["obj-raycluster", "head"],
        lights: ["frontend", "w0", "w1"],
        badge: [38, 336],
      },
    ],
  },
  {
    id: "raycluster",
    group: "ray",
    lens: "violet",
    label: "RayCluster",
    tip: "KubeRay's object for one Ray cluster: a head Pod plus optional groups of worker Pods, which Ray calls its nodes. Here the RayJob creates it, with only a head Pod.",
    lit: ["obj-raycluster", "head"],
    keep: ["control", "node-gpu", "op-kuberay"],
    dim: true,
    steps: [
      {
        text: "KubeRay creates the RayCluster from the RayJob, then the head Pod that the RayCluster describes.",
        arrows: ["createRayCluster"],
        packets: [{ arrow: "createRayCluster", label: "RayCluster" }],
        creates: ["obj-raycluster"],
        badge: [326, 168],
        label: { text: "creates", x: 338, y: 172 },
      },
      {
        text: "The scheduler puts the head Pod on a node with a free GPU.",
        arrows: ["schedHead"],
        packets: [{ arrow: "schedHead", label: "head Pod" }],
        creates: ["head"],
        badge: [193, 290],
        label: { text: "assigns a GPU node", x: 205, y: 294 },
      },
      {
        text: "Ray starts in the head Pod, including its dashboard and Jobs API on port 8265. Ray treats the Pod as one Ray node.",
        lights: ["proc-ray"],
        badge: [38, 336],
      },
      {
        text: "That's the whole Ray cluster, because this trainer needs one GPU. A bigger run adds a group of worker Pods, and Ray spreads the trainer across their GPUs.",
        arrows: ["rayWorker"],
        badge: [375, 326],
        ghost: "rayworker",
      },
    ],
  },
  {
    id: "rayjobscript",
    group: "ray",
    lens: "violet",
    label: "Ray job",
    tip: "The program that runs on a Ray cluster, here Slime's train.py. The RayJob object is how you ask KubeRay to run it.",
    lit: ["proc-slime", "proc-megatron"],
    keep: [
      "head",
      "proc-ray",
      "submitter",
      "frontend",
      "w0",
      "w1",
      "proc-sidecar0",
      "proc-sidecar1",
      "node-cpu",
      "node-gpu",
      "volume",
    ],
    dim: true,
    steps: [
      {
        text: "The submitter sends the training script to the Jobs API in the head Pod, on port 8265.",
        arrows: ["submit"],
        packets: [{ arrow: "submit", label: "train.py" }],
        badge: [140, 290],
        label: { text: "ray job submit", x: 132, y: 280, anchor: "end" },
      },
      {
        text: "Ray runs the script as the driver, on CPU. The driver starts Ray actors such as the Megatron-LM trainer, which gets the head's GPU.",
        lights: ["proc-slime", "proc-megatron"],
        badge: [38, 336],
      },
      {
        text: "At startup, Slime reads /server_info from each engine on port 30000, and checks the engine's settings against the ones it would have launched the engine with.",
        arrows: ["control"],
        packets: [{ arrow: "control", label: "/server_info" }],
        lights: ["proc-sglang0", "proc-sglang1"],
        badge: [375, 372],
        label: { text: "/server_info", x: 356, y: 390 },
      },
      {
        text: "Each round, Slime sends the rollouts through the frontend, scores the answers, and trains on them. Select Rollouts to follow one request.",
        arrows: ["rollouts", "route0", "route1"],
        badge: [409, 300],
        label: { text: "rollouts :8000", x: 417, y: 290 },
      },
      {
        text: "After each training step, it syncs the new weights to both engines through the shared volume. Select Weight sync to follow one sync.",
        arrows: ["write", "control", "load0", "load1"],
        badge: [330, 466],
        also: [[650, 466]],
        label: { text: "weight sync", x: 316, y: 472, anchor: "end" },
      },
    ],
  },
  {
    id: "rollouts",
    group: "flows",
    lens: "green",
    label: "Rollouts",
    tip: "How Slime gets its rollouts: each request goes through the Dynamo frontend to one SGLang engine, and the tokens stream back the same way.",
    more: "The frontend routes round-robin in this tutorial, the only routing mode tested with Slime.",
    lit: ["proc-slime", "frontend", "proc-sglang0", "proc-sglang1"],
    keep: ["head", "proc-megatron", "w0", "w1", "proc-sidecar0", "proc-sidecar1", "node-cpu", "node-gpu"],
    dim: true,
    steps: [
      {
        text: "Slime sends each rollout request to the frontend's Service on port 8000, with the prompt as token IDs. A round has 64 requests: 8 samples for each of 8 prompts.",
        arrows: ["rollouts"],
        packets: [{ arrow: "rollouts", label: "prompt" }],
        lights: ["frontend"],
        badge: [409, 300],
        label: { text: "/generate :8000", x: 417, y: 290 },
      },
      {
        text: "The frontend picks an engine for each request, round-robin, and sends it to that engine's Dynamo sidecar, which passes it to SGLang.",
        arrows: ["route0", "route1"],
        packets: [
          { arrow: "route0", label: "prompt" },
          { arrow: "route1", label: "prompt" },
        ],
        lights: ["proc-sglang0", "proc-sglang1"],
        badge: [560, 274],
        label: { text: "round-robin", x: 572, y: 280 },
      },
      {
        text: "The engine generates the answer on its GPU, and the sidecar streams the tokens back with their log-probabilities.",
        arrows: ["route0", "route1"],
        packets: [
          { arrow: "route0", label: "tokens", reverse: true },
          { arrow: "route1", label: "tokens", reverse: true },
        ],
        lights: ["frontend"],
        badge: [720, 314],
        label: { text: "tokens back", x: 732, y: 318 },
      },
      {
        text: "The frontend streams them back to Slime, which scores each answer: 1 if the final answer is right, 0 if not. When all 64 are in, Megatron-LM trains on them.",
        arrows: ["rollouts"],
        packets: [{ arrow: "rollouts", label: "tokens", reverse: true }],
        lights: ["proc-slime", "proc-megatron"],
        badge: [440, 231],
        label: { text: "streams back", x: 380, y: 222 },
      },
    ],
  },
  {
    id: "weights",
    group: "flows",
    lens: "amber",
    label: "Weight sync",
    tip: "How the engines get each new version of the weights: as files on the shared volume, with Slime driving each engine directly on port 30000.",
    more: "Slime also syncs once before the first rollout, so the engines start from the trainer's exact weights. The tutorial syncs through files because the default NCCL transport fails with the SGLang engines in these Dynamo images.",
    lit: ["proc-slime", "proc-megatron", "volume", "file-weights", "file-ckpt", "proc-sglang0", "proc-sglang1"],
    keep: ["head", "w0", "w1", "node-gpu"],
    dim: true,
    steps: [
      {
        text: "After each training step, Slime's Megatron-LM trainer saves the new weights to /data/weight-updates as a full Hugging Face checkpoint, such as weight_v000002, about 1.2 GB for Qwen3-0.6B.",
        arrows: ["write"],
        packets: [{ arrow: "write", label: "v2" }],
        creates: ["file-ckpt"],
        lights: ["file-weights"],
        badge: [330, 466],
        label: { text: "write v2", x: 316, y: 472, anchor: "end" },
      },
      {
        text: "Slime pauses generation on each engine, through the engine's own Service on port 30000. This control path doesn't go through the frontend.",
        arrows: ["control"],
        packets: [{ arrow: "control", label: "pause" }],
        badge: [375, 372],
        label: { text: "pause", x: 356, y: 390 },
      },
      {
        text: "It calls each engine's /update_weights_from_disk with the checkpoint's path.",
        arrows: ["control"],
        packets: [{ arrow: "control", label: "reload" }],
        badge: [409, 372],
        label: { text: "reload", x: 356, y: 404 },
      },
      {
        text: "Each engine reads the checkpoint from /data into its GPU memory, in place of the old weights.",
        arrows: ["load0", "load1"],
        packets: [
          { arrow: "load0", label: "v2" },
          { arrow: "load1", label: "v2" },
        ],
        lights: ["proc-sglang0", "proc-sglang1"],
        badge: [558, 466],
        also: [[742, 466]],
        label: { text: "load v2", x: 650, y: 472, anchor: "middle" },
      },
      {
        text: "Slime resumes generation, and the next round's rollouts use the new weights. Then it deletes the checkpoint directory.",
        arrows: ["control"],
        packets: [{ arrow: "control", label: "resume" }],
        deletes: ["file-ckpt"],
        badge: [443, 372],
        label: { text: "resume", x: 356, y: 418 },
      },
    ],
  },
];

const GROUPS: ReadonlyArray<{ id: GroupId; label: string }> = [
  { id: "kubernetes", label: "Kubernetes" },
  { id: "dynamo", label: "Dynamo" },
  { id: "ray", label: "Ray" },
  { id: "flows", label: "Flows" },
];

const TIP_WIDTH = 300;

type TipState = { id: SelId; left: number; top: number; width: number; caret: number };

const chipWidth = (text: string) => Math.round(text.length * 6.3 + 14);
const packetWidth = (text: string) => Math.round(text.length * 5.9 + 12);

/** Starts a SMIL animation when React inserts it. Module-level, so React calls it once per element. */
function startAnimation(element: SVGElement | null) {
  if (element instanceof SVGAnimationElement) element.beginElement();
}

/** Where an element stands at a point in the selected path. */
type Life = "" | " is-ghost" | " is-born" | " is-born is-first" | " is-gone" | " is-dying";

export function SlimeClusterMap() {
  const rootRef = useRef<HTMLDivElement>(null);
  const tipId = useId();
  const [selId, setSelId] = useState<SelId | null>(null);
  const [run, setRun] = useState(0);
  const [playhead, setPlayhead] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [pinnedStep, setPinnedStep] = useState<number | null>(null);
  const [hoveredStep, setHoveredStep] = useState<number | null>(null);
  const [tip, setTip] = useState<TipState | null>(null);
  const [reduceMotion, setReduceMotion] = useState(false);

  const sel = SELECTIONS.find((entry) => entry.id === selId) ?? null;
  const steps = sel?.steps ?? [];
  const tipSel = SELECTIONS.find((entry) => entry.id === tip?.id) ?? null;

  useEffect(() => {
    const query = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setReduceMotion(query.matches);
    update();
    query.addEventListener("change", update);
    return () => query.removeEventListener("change", update);
  }, []);

  // A new run restarts the timer, even when it begins at the same step as the old one.
  useEffect(() => {
    if (!playing) return;
    if (playhead >= steps.length) {
      setPlaying(false);
      return;
    }
    const timer = window.setTimeout(() => setPlayhead(playhead + 1), STEP_MS);
    return () => window.clearTimeout(timer);
  }, [playing, playhead, steps.length, run]);

  const isolated = hoveredStep ?? pinnedStep;
  const current = playing && playhead < steps.length ? playhead : null;
  // The step whose end state the diagram shows: the isolated step, the step
  // that is playing, or the whole path once it has played.
  const at = isolated ?? current ?? steps.length;

  const lifeOf = (id: string): Life => {
    if (!sel) return "";
    const born = steps.findIndex((step) => step.creates?.includes(id));
    const dies = steps.findIndex((step) => step.deletes?.includes(id));
    if (born >= 0 && at < born) return " is-ghost";
    if (born >= 0 && at === born && current === born) {
      return steps[born].createsFirst ? " is-born is-first" : " is-born";
    }
    if (dies >= 0 && at > dies) return " is-gone";
    if (dies >= 0 && at === dies) return current === dies ? " is-dying" : " is-gone";
    return "";
  };

  const lightsNow = (id: string) => {
    if (isolated !== null) return steps[isolated]?.lights?.includes(id) ?? false;
    if (current !== null) return steps[current]?.lights?.includes(id) ?? false;
    return false;
  };

  // In focus for the whole path: what the selection names, and what its steps
  // create or delete. A step's lights join them once the path reaches it.
  const usesEntry = steps.some((step) => step.arrows?.includes("entry"));
  const focus = new Set<string>([
    ...(sel?.lit ?? []),
    ...(sel?.keep ?? []),
    ...steps.flatMap((step) => [...(step.creates ?? []), ...(step.deletes ?? [])]),
    ...steps.slice(0, Math.min(at, steps.length - 1) + 1).flatMap((step) => step.lights ?? []),
    ...(usesEntry ? ["you"] : []),
  ]);
  if (focus.has("w0") || focus.has("w1")) focus.add("engines");
  // A selection that names some of a Pod's processes blurs that Pod's other processes.
  const named = new Set<string>([...(sel?.lit ?? []), ...(sel?.keep ?? [])]);
  const podsWithNamedProcs = new Set(
    PODS.filter((pod) => pod.procs.some((proc) => named.has(proc.id))).map((pod) => pod.id),
  );

  /**
   * Emphasis for one element: lit by the selection, pulsing as a packet
   * arrives, or blurred into the background. Files and processes follow the
   * volume or Pod that holds them, so they only blur on their own when
   * `dimmable` says so.
   */
  const state = (id: string, dimmable = true) => {
    if (!sel) return "";
    let classes = lifeOf(id);
    if (sel.lit.includes(id) || (id === "you" && usesEntry)) classes += " is-lit";
    if (lightsNow(id)) classes += current !== null && isolated === null ? " is-pulse" : " is-lit";
    if (dimmable && sel.dim && !focus.has(id)) classes += " is-dim";
    return classes;
  };

  const stepState = (index: number) => {
    if (isolated !== null) return index === isolated ? " is-active" : " is-faded";
    if (current !== null) return index === current ? " is-current" : "";
    return "";
  };

  const select = (id: SelId | null) => {
    const next = SELECTIONS.find((entry) => entry.id === id);
    const count = next?.steps?.length ?? 0;
    const animate = count > 0 && !reduceMotion;
    setSelId(id);
    setPinnedStep(null);
    setHoveredStep(null);
    setTip(null);
    setRun(run + 1);
    setPlayhead(animate ? 0 : count);
    setPlaying(animate);
  };

  const replay = () => {
    setPinnedStep(null);
    setHoveredStep(null);
    setRun(run + 1);
    setPlayhead(0);
    setPlaying(true);
  };

  const stopPlaying = () => {
    setPlaying(false);
    setPlayhead(steps.length);
  };

  const isolate = (index: number | null, pin: boolean) => {
    if (playing) stopPlaying();
    if (pin) setPinnedStep(index);
    else setHoveredStep(index);
  };

  const showTip = (id: SelId, button: HTMLElement) => {
    const root = rootRef.current;
    if (!root) return;
    const box = root.getBoundingClientRect();
    const rect = button.getBoundingClientRect();
    const width = Math.min(TIP_WIDTH, box.width);
    const center = rect.left - box.left + rect.width / 2;
    const left = Math.max(0, Math.min(center - width / 2, box.width - width));
    setTip({ id, left, top: rect.bottom - box.top + 8, width, caret: center - left });
  };

  const shownSteps = steps
    .map((step, index) => ({ step, index }))
    .filter(({ index }) => current === null || index <= current);

  const packetStep = isolated ?? current;
  const looping = isolated !== null;
  const packets =
    sel && packetStep !== null && !reduceMotion
      ? (steps[packetStep]?.packets ??
        (steps[packetStep]?.arrows ?? []).map((arrow): Packet => ({ arrow })))
      : [];

  const ckptLife = lifeOf("file-ckpt");
  const showCkpt = selId === "weights" && ckptLife !== " is-ghost" && ckptLife !== " is-gone";

  return (
    <div
      ref={rootRef}
      className={`slclu not-prose${sel ? ` has-sel slclu--${sel.lens}` : ""}`}
      style={{ "--slclu-travel": `${TRAVEL_S}s` } as CSSProperties}
    >
      <SlimeClusterMapStyles />

      <div className="slclu-terms" role="group" aria-label="Terms and flows">
        {GROUPS.map((group) => (
          <div key={group.id} className={`slclu-terms__group slclu-terms__group--${group.id}`}>
            <span className="slclu-terms__label">{group.label}</span>
            {SELECTIONS.filter((entry) => entry.group === group.id).map((entry) => (
              <button
                key={entry.id}
                type="button"
                className={`slclu-term slclu-term--${entry.lens}`}
                aria-pressed={selId === entry.id}
                aria-describedby={tip?.id === entry.id ? tipId : undefined}
                onMouseEnter={(event) => showTip(entry.id, event.currentTarget)}
                onMouseLeave={() => setTip(null)}
                onFocus={(event) => showTip(entry.id, event.currentTarget)}
                onBlur={() => setTip(null)}
                onKeyDown={(event) => {
                  if (event.key === "Escape") setTip(null);
                }}
                onClick={() => select(selId === entry.id ? null : entry.id)}
              >
                {entry.label}
              </button>
            ))}
          </div>
        ))}
      </div>

      {tip && tipSel ? (
        <div
          className={`slclu-tip slclu-tip--${tipSel.lens}`}
          role="tooltip"
          id={tipId}
          style={{ left: tip.left, top: tip.top, width: tip.width, "--slclu-caret": `${tip.caret}px` } as CSSProperties}
        >
          <span className="slclu-tip__term">{tipSel.label}</span>
          {tipSel.tip}
        </div>
      ) : null}

      <div className="slclu-stage">
        <svg
          className="slclu-svg"
          viewBox="0 0 860 566"
          role="img"
          aria-label="The Slime tutorial on a Kubernetes cluster. The control plane holds the scheduler, which assigns each Pod to a node, and the API server, which stores the objects you apply. A CPU node runs the RayJob's submitter Pod and the KubeRay operator on the left, and the Dynamo frontend and the Dynamo operator on the right. A GPU node runs the Ray head Pod, with the Slime driver and Ray on CPU and the Megatron-LM trainer on one GPU, and two SGLang worker Pods with one GPU each. Slime sends rollout requests to the frontend on port 8000, which routes each one to an engine, and the tokens come back the same way. Slime controls each engine directly on port 30000. The trainer writes each weight update to the shared slime-data volume, and the engines load it from there."
        >
          <g className={`slclu-you${state("you")}`}>
            <title>You, running kubectl and Helm from outside the cluster.</title>
            <rect x={451} y={6} width={136} height={24} rx={7} />
            <text x={519} y={22} textAnchor="middle">
              {">_ kubectl · helm"}
            </text>
          </g>

          <rect className={`slclu-frame${state("frame", false)}`} x={8} y={40} width={844} height={518} rx={16} />
          <text className="slclu-zone-label" x={24} y={58}>
            KUBERNETES CLUSTER
          </text>
          <text className="slclu-note" x={836} y={58} textAnchor="end">
            1 GPU for training · 2 GPUs for inference
          </text>

          <g className={`slclu-box slclu-box--control${state("control")}`}>
            <rect className="slclu-box__bg" x={24} y={68} width={812} height={84} rx={12} />
            <text className="slclu-zone-label" x={38} y={86}>
              CONTROL PLANE
            </text>
            <text className="slclu-note" x={822} y={86} textAnchor="end">
              run by the cloud provider on AKS, EKS, and GKE
            </text>
            <rect className="slclu-sub" x={38} y={96} width={168} height={48} rx={9} />
            <text className="slclu-box__title" x={50} y={115}>
              scheduler
            </text>
            <text className="slclu-sub__text" x={50} y={135}>
              picks each Pod&apos;s node
            </text>
            <rect className="slclu-sub" x={222} y={96} width={600} height={48} rx={9} />
            <text className="slclu-box__title" x={236} y={115}>
              API server
            </text>
            <text className="slclu-sub__text" x={316} y={115}>
              stores the objects you apply
            </text>
            {OBJECTS.map((object) => {
              const width = chipWidth(object.text);
              const x = object.cx - width / 2;
              return (
                <g key={object.id} className={`slclu-object slclu-own--${object.owner}${state(object.id)}`}>
                  <title>{object.title}</title>
                  <rect x={x} y={121} width={width} height={18} rx={5} />
                  <text x={object.cx} y={133.5} textAnchor="middle">
                    {object.text}
                  </text>
                </g>
              );
            })}
          </g>

          <g className={`slclu-box slclu-box--node${state("node-cpu")}`}>
            <title>
              A node without GPUs, such as a node in a CPU or system node pool. The Pods drawn here request no GPU, so the
              scheduler could also place them on a GPU node.
            </title>
            <rect className="slclu-box__bg" x={24} y={182} width={812} height={86} rx={12} />
            <text className="slclu-zone-label" x={38} y={200}>
              CPU NODE
            </text>
          </g>

          <g className={`slclu-box slclu-box--node${state("node-gpu")}`}>
            <title>
              A node with GPUs. The scheduler places the Pods that request a GPU on nodes like this one, and can spread
              them across several.
            </title>
            <rect className="slclu-box__bg" x={24} y={300} width={812} height={156} rx={12} />
            <text className="slclu-zone-label" x={38} y={318}>
              GPU NODE
            </text>
            <g className="slclu-gpus">
              <title>This node has 8 GPUs. The tutorial uses 3: one for the trainer and one for each engine.</title>
              {GPU_SLOTS.map((slot, index) => (
                <rect
                  key={index}
                  className={`slclu-gpu slclu-gpu--${slot}`}
                  x={576 + index * 14}
                  y={309}
                  width={10}
                  height={10}
                  rx={2}
                />
              ))}
            </g>
          </g>

          <g className={`slclu-box slclu-box--volume${state("volume")}`}>
            <rect className="slclu-box__bg" x={24} y={482} width={812} height={60} rx={12} />
            <text className="slclu-zone-label" x={38} y={501}>
              SHARED VOLUME · slime-data PVC · ReadWriteMany · mounted at /data
            </text>
            {FILES.reduce<{ x: number; nodes: ReactNode[] }>(
              (row, file) => {
                const width = chipWidth(file.text);
                if (file.id !== "file-ckpt" || showCkpt) {
                  row.nodes.push(
                    <g
                      key={file.id}
                      className={`slclu-file${file.id === "file-ckpt" ? " slclu-file--new" : ""}${state(file.id, false)}`}
                    >
                      <rect x={row.x} y={512} width={width} height={18} rx={5} />
                      <text x={row.x + 7} y={524.5}>
                        {file.text}
                      </text>
                    </g>,
                  );
                }
                row.x += width + 8;
                return row;
              },
              { x: 38, nodes: [] },
            ).nodes}
          </g>

          <rect className={`slclu-engines${state("engines")}`} x={470} y={328} width={360} height={92} rx={12} />

          {PODS.map((pod) => (
            <g key={pod.id} className={`slclu-pod slclu-own--${pod.owner}${state(pod.id)}`}>
              <title>{`${pod.name} Pod. ${pod.detail}`}</title>
              <rect className="slclu-pod__halo" x={pod.x} y={pod.y} width={pod.w} height={pod.h} rx={9} />
              <rect className="slclu-pod__box" x={pod.x} y={pod.y} width={pod.w} height={pod.h} rx={9} />
              <text className="slclu-pod__name" x={pod.x + 10} y={pod.y + 15}>
                {pod.name} Pod
              </text>
              {pod.procs.map((proc, index) => {
                const y = pod.y + 24 + index * 24;
                return (
                  <g
                    key={proc.id}
                    className={`slclu-proc slclu-own--${proc.owner}${state(proc.id, podsWithNamedProcs.has(pod.id))}`}
                  >
                    <rect className="slclu-proc__bg" x={pod.x + 5} y={y - 2} width={pod.w - 10} height={20} rx={5} />
                    <rect className="slclu-proc__lit" x={pod.x + 5} y={y - 2} width={pod.w - 10} height={20} rx={5} />
                    <g className={`slclu-chip slclu-chip--${proc.on === "GPU" ? proc.role : "cpu"}`}>
                      <rect x={pod.x + 10} y={y} width={32} height={16} rx={4} />
                      <text x={pod.x + 26} y={y + 11.5} textAnchor="middle">
                        {proc.on}
                      </text>
                    </g>
                    <text className="slclu-proc__name" x={pod.x + 49} y={y + 12}>
                      {proc.name}
                    </text>
                    {proc.note ? (
                      <text className="slclu-proc__note" x={pod.x + pod.w - 12} y={y + 12} textAnchor="end">
                        {proc.note}
                      </text>
                    ) : null}
                  </g>
                );
              })}
            </g>
          ))}

          <g className="slclu-flows">
            {FLOW_LINES.map((line) => (
              <g key={line.id} className={`slclu-line slclu-line--${line.tone} slclu-line--${line.kind}`}>
                <path d={DRAWN[line.id].d} />
                {DRAWN[line.id].heads.map((points) => (
                  <polygon key={points} points={points} />
                ))}
              </g>
            ))}
            {FLOW_LABELS.map((label) => (
              <text
                key={`${label.text}-${label.x}`}
                className={`slclu-line-label slclu-line-label--${label.tone}`}
                x={label.x}
                y={label.y}
                textAnchor={label.anchor ?? "start"}
              >
                {label.text}
              </text>
            ))}
          </g>

          {sel && steps.length ? (
            <g key={`${sel.id}-${run}`} className="slclu-flow" aria-hidden="true">
              {shownSteps.map(({ step, index }) => (
                <g key={index} className={`slclu-flow__step${stepState(index)}`}>
                  {step.ghost ? (
                    <g className="slclu-ghost">
                      <rect
                        className="slclu-ghost__box"
                        x={GHOST_BOX.x}
                        y={GHOST_BOX.y}
                        width={GHOST_BOX.w}
                        height={GHOST_BOX.h}
                        rx={9}
                      />
                      <text className="slclu-ghost__name" x={GHOST_BOX.x + 8} y={GHOST_BOX.y + 15}>
                        {GHOSTS[step.ghost].name}
                      </text>
                      <rect
                        className="slclu-ghost__chip"
                        x={GHOST_BOX.x + 8}
                        y={GHOST_BOX.y + 23}
                        width={32}
                        height={16}
                        rx={4}
                      />
                      <text className="slclu-ghost__on" x={GHOST_BOX.x + 24} y={GHOST_BOX.y + 34.5} textAnchor="middle">
                        {GHOSTS[step.ghost].on}
                      </text>
                      <text className="slclu-ghost__note" x={GHOST_BOX.x + 45} y={GHOST_BOX.y + 35}>
                        {GHOSTS[step.ghost].note}
                      </text>
                    </g>
                  ) : null}
                  {step.arrows?.map((id) => (
                    <g key={id} className={`slclu-arrow${ARROWS[id].dashed ? " slclu-arrow--dashed" : ""}`}>
                      <path d={DRAWN[id].d} pathLength={1} />
                      {DRAWN[id].heads.map((points) => (
                        <polygon key={points} points={points} />
                      ))}
                    </g>
                  ))}
                </g>
              ))}
              {shownSteps.map(({ step, index }) => (
                <g key={`mark-${index}`} className={`slclu-flow__mark${stepState(index)}`}>
                  {step.label ? (
                    <text
                      className="slclu-flow__label"
                      x={step.label.x}
                      y={step.label.y}
                      textAnchor={step.label.anchor ?? "start"}
                    >
                      {step.label.text}
                    </text>
                  ) : null}
                  {[step.badge, ...(step.also ?? [])].map(([x, y]) => (
                    <g key={`${x},${y}`} className="slclu-badge">
                      <circle cx={x} cy={y} r={8.5} />
                      <text x={x} y={y + 3.7} textAnchor="middle">
                        {index + 1}
                      </text>
                    </g>
                  ))}
                </g>
              ))}
              {packets.map((packet, index) => {
                const width = packet.label ? packetWidth(packet.label) : 0;
                const keyPoints = packet.reverse ? "1;0" : "0;1";
                return (
                  <g
                    key={`${run}-${packetStep}-${looping ? "loop" : "once"}-${index}`}
                    className={`slclu-packet${looping ? " slclu-packet--loop" : " slclu-packet--once"}`}
                  >
                    {packet.label ? (
                      <>
                        <rect x={-width / 2} y={-8} width={width} height={16} rx={8} />
                        <text x={0} y={3.4} textAnchor="middle">
                          {packet.label}
                        </text>
                      </>
                    ) : (
                      <circle r={4.5} />
                    )}
                    {looping ? (
                      <>
                        <animateMotion
                          ref={startAnimation}
                          begin="indefinite"
                          dur={`${TRAVEL_S + 0.7}s`}
                          repeatCount="indefinite"
                          path={DRAWN[packet.arrow].motion}
                          keyPoints={packet.reverse ? "1;0;0" : "0;1;1"}
                          keyTimes="0;0.62;1"
                          calcMode="linear"
                        />
                        <animate
                          ref={startAnimation}
                          attributeName="opacity"
                          begin="indefinite"
                          dur={`${TRAVEL_S + 0.7}s`}
                          repeatCount="indefinite"
                          values="0;1;1;0;0"
                          keyTimes="0;0.06;0.62;0.8;1"
                        />
                      </>
                    ) : (
                      <animateMotion
                        ref={startAnimation}
                        begin="indefinite"
                        dur={`${TRAVEL_S}s`}
                        fill="freeze"
                        path={DRAWN[packet.arrow].motion}
                        keyPoints={keyPoints}
                        keyTimes="0;1"
                        calcMode="linear"
                      />
                    )}
                  </g>
                );
              })}
            </g>
          ) : null}
        </svg>
      </div>

      <div className="slclu-legend">
        <span>
          <i className="slclu-key slclu-key--dynamo" aria-hidden="true" /> Dynamo
        </span>
        <span>
          <i className="slclu-key slclu-key--slime" aria-hidden="true" /> Slime
        </span>
        <span>
          <i className="slclu-key slclu-key--kuberay" aria-hidden="true" /> KubeRay and Ray
        </span>
        <span>
          <i className="slclu-key slclu-key--kubernetes" aria-hidden="true" /> Kubernetes
        </span>
        <span>
          <svg className="slclu-key-line" viewBox="0 0 22 10" aria-hidden="true">
            <path d="M1 5H15" />
            <polygon points="21,5 14,1.5 14,8.5" />
          </svg>
          data
        </span>
        <span>
          <svg className="slclu-key-line slclu-key-line--dashed" viewBox="0 0 22 10" aria-hidden="true">
            <path d="M1 5H15" />
            <polygon points="21,5 14,1.5 14,8.5" />
          </svg>
          control
        </span>
        <span>
          <i className="slclu-key slclu-key--training" aria-hidden="true" />
          <i className="slclu-key slclu-key--inference" aria-hidden="true" />
          <i className="slclu-key slclu-key--free" aria-hidden="true" /> GPU: training, inference, free
        </span>
      </div>

      <div className="slclu-panel">
        <div className="slclu-panel__head">
          <div aria-live="polite">
            {sel ? (
              <>
                <p className="slclu-panel__title">
                  <span className="slclu-panel__group">{GROUPS.find((group) => group.id === sel.group)?.label}</span>
                  {sel.label}
                </p>
                <p className="slclu-panel__text">{sel.tip}</p>
                {sel.more ? <p className="slclu-panel__more">{sel.more}</p> : null}
              </>
            ) : (
              <>
                <p className="slclu-panel__title">How the parts fit together</p>
                <p className="slclu-panel__text">
                  Each box with a name is a Pod, colored by who runs it, and each row inside a Pod is a process on CPU or
                  GPU. Solid arrows carry data and dashed arrows carry control. Select a term or a flow to bring its parts
                  forward and play its path step by step.
                </p>
              </>
            )}
          </div>
          {steps.length && !reduceMotion ? (
            <button
              type="button"
              className="slclu-replay"
              onClick={playing ? stopPlaying : replay}
              aria-label={playing ? "Show every step now" : "Play the path again"}
            >
              <span aria-hidden="true">{playing ? "⇥" : "↺"}</span> {playing ? "Skip" : "Replay"}
            </button>
          ) : null}
        </div>
        {steps.length ? (
          <ol className="slclu-steps" onMouseLeave={() => setHoveredStep(null)}>
            {steps.map((step, index) => (
              <li key={index}>
                <button
                  type="button"
                  className={`slclu-step${stepState(index)}${current !== null && index > current ? " is-upcoming" : ""}`}
                  aria-pressed={pinnedStep === index}
                  aria-current={current === index ? "step" : undefined}
                  onMouseEnter={() => isolate(index, false)}
                  onFocus={() => isolate(index, false)}
                  onBlur={() => setHoveredStep(null)}
                  onClick={() => isolate(pinnedStep === index ? null : index, true)}
                >
                  <span className="slclu-step__num" aria-hidden="true">
                    {index + 1}
                  </span>
                  <span>{step.text}</span>
                </button>
              </li>
            ))}
          </ol>
        ) : null}
        {sel ? null : (
          <div className="slclu-starts">
            <button type="button" className="slclu-start slclu-start--green" onClick={() => select("dgd")}>
              <span aria-hidden="true">▶</span> Deploy a DynamoGraphDeployment
            </button>
            <button type="button" className="slclu-start slclu-start--amber" onClick={() => select("weights")}>
              <span aria-hidden="true">▶</span> Follow a weight sync
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

export default SlimeClusterMap;
