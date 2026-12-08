/*
 * SPDX-FileCopyrightText: Copyright (c) 2025-2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
 * SPDX-License-Identifier: Apache-2.0
 *
 * SlimeClusterMap — the system overview of the Slime tutorial: who runs each
 * part, where it runs on a Kubernetes cluster, how rollouts, engine control,
 * and weights move between the parts, and what the overlapping terms mean.
 *
 * Its shape follows the system-design diagram from the Slime docs review:
 * KubeRay's side on the left, where Slime trains, and Dynamo's side on the
 * right, where the engines serve rollouts, with the shared volume below and
 * the paths between them drawn and labeled. Each side holds its Pods by the
 * kind of node they need. Pods that need no GPU sit in a small CPU node,
 * because any node with room can run them. Pods that need a GPU sit in a GPU
 * node, which shows its GPUs and which process uses each one, so the weights
 * visibly leave the trainer's GPU for the volume and land in each engine's
 * GPU. The control plane stays in the background with its own nodes and the
 * API server. Every Pod, process, and object takes its owner's color, so the
 * overview needs no clicks.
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
 * from the RayJob, on three GPUs. Keep them in step with the tutorial.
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
  /** The GPU bay that a GPU process uses. */
  bay?: string;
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
  /** A one-row Pod in a CPU node. */
  compact?: boolean;
  procs: readonly Proc[];
};

/** Where a Pod's process rows sit. CPU nodes use the compact rows. */
const ROWS = {
  normal: { start: 24, rowH: 20, chipX: 10, chipW: 32, chipH: 16, nameX: 49 },
  compact: { start: 19, rowH: 17, chipX: 8, chipW: 28, chipH: 13, nameX: 42 },
} as const;

const PODS: readonly Pod[] = [
  {
    id: "submitter",
    x: 44,
    y: 178,
    w: 138,
    h: 38,
    owner: "kuberay",
    name: "submitter",
    compact: true,
    detail:
      "A Kubernetes Job that KubeRay starts once Ray is ready. Runs ray job submit and streams the driver log. Requests no GPU, so it can run on any node.",
    procs: [{ id: "proc-submit", name: "ray job submit", on: "CPU", owner: "kuberay" }],
  },
  {
    id: "op-kuberay",
    x: 190,
    y: 178,
    w: 138,
    h: 38,
    owner: "kuberay",
    name: "kuberay-operator",
    compact: true,
    detail:
      "Installed once per cluster by the kuberay-operator Helm chart. Watches RayJobs and RayClusters. Requests no GPU, so it can run on any node.",
    procs: [{ id: "proc-op-kuberay", name: "operator", on: "CPU", owner: "kuberay" }],
  },
  {
    id: "frontend",
    x: 498,
    y: 178,
    w: 160,
    h: 38,
    owner: "dynamo",
    name: "frontend",
    compact: true,
    detail: "dynamo-frontend image. Serves rollout requests on port 8000. Requests no GPU, so it can run on any node.",
    procs: [{ id: "proc-frontend", name: "Dynamo frontend", on: "CPU", owner: "dynamo" }],
  },
  {
    id: "op-dynamo",
    x: 668,
    y: 178,
    w: 148,
    h: 38,
    owner: "dynamo",
    name: "dynamo-operator",
    compact: true,
    detail:
      "Installed once per cluster by the dynamo-platform Helm chart. Watches DynamoGraphDeployments. Requests no GPU, so it can run on any node.",
    procs: [{ id: "proc-op-dynamo", name: "operator", on: "CPU", owner: "dynamo" }],
  },
  {
    id: "head",
    x: 46,
    y: 266,
    w: 280,
    h: 102,
    owner: "kuberay",
    name: "Ray head",
    detail: "Slime image. Requests 1 GPU, 16 CPUs, and 200 GiB of memory, and mounts /data.",
    procs: [
      { id: "proc-slime", name: "Slime driver", on: "CPU", owner: "slime", note: "drives the GRPO loop" },
      { id: "proc-ray", name: "Ray runtime", on: "CPU", owner: "kuberay", note: "dashboard, Jobs API" },
      {
        id: "proc-megatron",
        name: "Megatron-LM",
        on: "GPU",
        owner: "slime",
        role: "training",
        note: "trains the policy",
        bay: "bay-l0",
      },
    ],
  },
  {
    id: "w0",
    x: 500,
    y: 274,
    w: 152,
    h: 78,
    owner: "dynamo",
    name: "worker-0",
    detail: "sglang-runtime image. Requests 1 GPU, serves the SGLang API on port 30000, and mounts /data.",
    procs: [
      { id: "proc-sidecar0", name: "Dynamo sidecar", on: "CPU", owner: "dynamo" },
      { id: "proc-sglang0", name: "SGLang engine", on: "GPU", owner: "dynamo", role: "inference", bay: "bay-r0" },
    ],
  },
  {
    id: "w1",
    x: 662,
    y: 274,
    w: 152,
    h: 78,
    owner: "dynamo",
    name: "worker-1",
    detail: "sglang-runtime image. Requests 1 GPU, serves the SGLang API on port 30000, and mounts /data.",
    procs: [
      { id: "proc-sidecar1", name: "Dynamo sidecar", on: "CPU", owner: "dynamo" },
      { id: "proc-sglang1", name: "SGLang engine", on: "GPU", owner: "dynamo", role: "inference", bay: "bay-r2" },
    ],
  },
];

const POD_IDS = PODS.map((pod) => pod.id);
const CPU_POD_IDS = PODS.filter((pod) => pod.compact).map((pod) => pod.id);

/** The objects in the API server that the terms refer to, each above the operator that watches it. */
const OBJECTS: ReadonlyArray<{ id: string; text: string; cx: number; owner: Owner; title: string }> = [
  { id: "obj-rayjob", text: "RayJob", cx: 226, owner: "kuberay", title: "The RayJob, from Train." },
  {
    id: "obj-raycluster",
    text: "RayCluster",
    cx: 296,
    owner: "kuberay",
    title: "The RayCluster that KubeRay creates from the RayJob.",
  },
  {
    id: "obj-pvc",
    text: "PVC",
    cx: 424,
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

type Box = { x: number; y: number; w: number; h: number };

/** The two sides, each with a CPU node for its Pods without GPUs and a GPU node for the rest. */
const SIDES: ReadonlyArray<{
  id: "l" | "r";
  owner: Owner;
  name: string;
  role: string;
  group: Box;
  lane: Box;
  gpu: Box;
}> = [
  {
    id: "l",
    owner: "kuberay",
    name: "KUBERAY",
    role: "runs the training job",
    group: { x: 24, y: 142, w: 324, h: 320 },
    lane: { x: 34, y: 170, w: 304, h: 52 },
    gpu: { x: 34, y: 236, w: 304, h: 204 },
  },
  {
    id: "r",
    owner: "dynamo",
    name: "DYNAMO",
    role: "serves the rollouts",
    group: { x: 478, y: 142, w: 358, h: 320 },
    lane: { x: 488, y: 170, w: 338, h: 52 },
    gpu: { x: 488, y: 236, w: 338, h: 204 },
  },
];

/** The width of the CPU NODE label, which sits in a gap in its node's top border. */
const LANE_LABEL_W = 56;

const BAY_Y = 386;
const BAY_H = 40;

/** Each GPU node's four GPUs. The tutorial uses three: one for the trainer and one for each engine. */
const BAYS: ReadonlyArray<{
  id: string;
  side: "l" | "r";
  index: number;
  x: number;
  w: number;
  role: "training" | "inference" | "free";
  label: string;
}> = [
  ...[0, 1, 2, 3].map((index) => ({
    id: `bay-l${index}`,
    side: "l" as const,
    index,
    x: 46 + index * 72,
    w: 64,
    role: index === 0 ? ("training" as const) : ("free" as const),
    label: index === 0 ? "trainer" : "free",
  })),
  ...[0, 1, 2, 3].map((index) => ({
    id: `bay-r${index}`,
    side: "r" as const,
    index,
    x: 500 + index * 80.5,
    w: 72.5,
    role: index === 0 || index === 2 ? ("inference" as const) : ("free" as const),
    label: index === 0 ? "engine 0" : index === 2 ? "engine 1" : "free",
  })),
];

/** The lines from each GPU process down to its GPU. */
const CONNECTORS = PODS.flatMap((pod) =>
  pod.procs
    .filter((proc) => proc.bay)
    .map((proc) => {
      const rows = pod.compact ? ROWS.compact : ROWS.normal;
      return { id: proc.bay ?? "", role: proc.role, x: pod.x + rows.chipX + rows.chipW / 2, y: pod.y + pod.h };
    }),
);

type ArrowId =
  | "entry"
  | "watchDgd"
  | "createDgd"
  | "watchRayJob"
  | "createRayCluster"
  | "schedCpuL"
  | "schedCpuR"
  | "schedGpuL"
  | "schedGpuR"
  | "schedFrontend"
  | "anyNode"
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
  | "mgHead"
  | "mgWorkers";

type ArrowSpec = { points: readonly Pt[]; both?: boolean; dashed?: boolean };

/**
 * Every arrow, as a polyline. The control plane's arrows drop through the
 * gutter between the two sides: x = 370 reaches KubeRay's side and x = 456
 * Dynamo's. Rollouts and engine control leave the Slime driver's row and
 * cross the same gutter. Weights leave the trainer's GPU and enter each
 * engine's GPU, and the mounts pass between the GPUs.
 */
const ARROWS: Record<ArrowId, ArrowSpec> = {
  entry: { points: [[424, 30], [424, 74]] },
  watchRayJob: { points: [[226, 110], [226, 178]] },
  createRayCluster: { points: [[296, 178], [296, 110]] },
  watchDgd: { points: [[720, 110], [720, 178]] },
  createDgd: { points: [[790, 178], [790, 110]] },
  schedCpuL: { points: [[370, 118], [370, 197], [338, 197]] },
  schedCpuR: { points: [[456, 118], [456, 197], [488, 197]] },
  schedGpuL: { points: [[370, 118], [370, 250], [338, 250]] },
  schedGpuR: { points: [[456, 118], [456, 250], [488, 250]] },
  schedFrontend: { points: [[456, 118], [456, 197], [498, 197]] },
  anyNode: { points: [[620, 216], [620, 252]], dashed: true },
  submit: { points: [[140, 216], [140, 266]] },
  rollouts: { points: [[326, 296], [370, 296], [370, 197], [498, 197]], both: true },
  route0: { points: [[576, 216], [576, 274]] },
  route1: { points: [[576, 216], [576, 228], [738, 228], [738, 274]] },
  control: { points: [[326, 304], [494, 304]], dashed: true },
  write: { points: [[78, 426], [78, 486]] },
  load0: { points: [[536.25, 486], [536.25, 426]] },
  load1: { points: [[697.25, 486], [697.25, 426]] },
  mountHead: { points: [[114, 368], [114, 486]] },
  mountW0: { points: [[576, 352], [576, 486]] },
  mountW1: { points: [[738, 352], [738, 486]] },
  mgHead: { points: [[250, 216], [250, 266]], dashed: true },
  mgWorkers: { points: [[790, 216], [790, 268]], dashed: true },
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

/**
 * A rounded rectangle's outline whose top edge starts at `gapEnd`, leaving a
 * gap after the top-left corner for a label that sits on the border. A text
 * halo would leave the border showing through the spaces between words.
 */
function gappedRect(box: Box, radius: number, gapEnd: number): string {
  const { x, y, w, h } = box;
  const r = radius;
  return [
    `M${gapEnd} ${y}`,
    `H${x + w - r}`,
    `A${r} ${r} 0 0 1 ${x + w} ${y + r}`,
    `V${y + h - r}`,
    `A${r} ${r} 0 0 1 ${x + w - r} ${y + h}`,
    `H${x + r}`,
    `A${r} ${r} 0 0 1 ${x} ${y + h - r}`,
    `V${y + r}`,
    `A${r} ${r} 0 0 1 ${x + r} ${y}`,
  ].join(" ");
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

/** The arrows that start in or end at the control plane. A path that uses one keeps the control plane in focus. */
const CONTROL_ARROWS = new Set<ArrowId>([
  "entry",
  "watchDgd",
  "createDgd",
  "watchRayJob",
  "createRayCluster",
  "schedCpuL",
  "schedCpuR",
  "schedGpuL",
  "schedGpuR",
  "schedFrontend",
]);

type Tone = "green" | "amber" | "violet" | "gray";

/**
 * The paths that the overview always shows, after the system-design diagram:
 * solid for data, dashed for control, dotted for an operator managing its
 * Pods. Each takes the color of the side that acts: Dynamo serves and loads,
 * Slime writes and controls, KubeRay submits.
 */
const FLOW_LINES: ReadonlyArray<{ id: ArrowId; tone: Tone; kind: "data" | "control" | "manage" }> = [
  { id: "entry", tone: "gray", kind: "control" },
  { id: "mgHead", tone: "violet", kind: "manage" },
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
  { text: "submit :8265", x: 148, y: 232, tone: "violet" },
  { text: "rollouts :8000", x: 378, y: 250, tone: "green" },
  { text: "control :30000", x: 356, y: 322, tone: "amber" },
  { text: "write weights", x: 88, y: 478, tone: "amber" },
  { text: "load weights", x: 616.75, y: 478, anchor: "middle", tone: "green" },
];

/** Where a bigger run's Ray worker Pods would go: around the free GPUs. It isn't in the tutorial. */
const RAY_WORKER_GHOST = { x: 112, y: 377, w: 220, h: 55 };
/** The width of the ghost's label, which sits in a gap in its top border. */
const GHOST_LABEL_W = 183;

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
  /** Outline the free GPUs that a bigger run's Ray worker Pods would use. */
  ghost?: boolean;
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

const ENTRY_BADGE: Pt = [424, 52];
const entryLabel = (text: string): Label => ({ text, x: 436, y: 56 });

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
        label: entryLabel("the only way in"),
      },
    ],
  },
  {
    id: "control",
    group: "kubernetes",
    lens: "blue",
    label: "Control plane",
    tip: "The part of Kubernetes that stores every object and decides where each Pod runs: the API server, the scheduler, and the built-in controllers. It runs on its own nodes, apart from the tutorial's Pods.",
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
        label: entryLabel("sends objects"),
      },
      {
        text: "For each new Pod, the scheduler, which is part of the control plane, picks a node with room for the CPU, memory, and GPUs that the Pod requests.",
        arrows: ["schedCpuL", "schedCpuR", "schedGpuL", "schedGpuR"],
        packets: [
          { arrow: "schedCpuL", label: "Pod" },
          { arrow: "schedCpuR", label: "Pod" },
          { arrow: "schedGpuL", label: "Pod" },
          { arrow: "schedGpuR", label: "Pod" },
        ],
        lights: ["lane-l", "lane-r", "gpu-l", "gpu-r"],
        badge: [370, 160],
        also: [[456, 160]],
        label: { text: "schedules", x: 413, y: 136, anchor: "middle" },
      },
      {
        text: "The kubelet, an agent on every node, starts the containers of each Pod assigned to its node.",
        lights: POD_IDS,
        badge: [34, 222],
        also: [
          [488, 222],
          [34, 440],
          [488, 440],
        ],
      },
    ],
  },
  {
    id: "node",
    group: "kubernetes",
    lens: "blue",
    label: "Node",
    tip: "One machine in the cluster, usually a VM. A GPU node has GPUs; a CPU node has none.",
    lit: ["lane-l", "lane-r", "gpu-l", "gpu-r"],
    dim: false,
    steps: [
      {
        text: "The scheduler puts each Pod that requests a GPU, here the Ray head and both workers, on a node with a free GPU. Each Pod gets its GPU to itself, and the three can share one GPU node or spread across several.",
        arrows: ["schedGpuL", "schedGpuR"],
        packets: [
          { arrow: "schedGpuL", label: "head" },
          { arrow: "schedGpuR", label: "workers" },
        ],
        lights: ["head", "w0", "w1", "bay-l0", "bay-r0", "bay-r2"],
        badge: [370, 232],
        also: [[456, 232]],
        label: { text: "need a GPU", x: 413, y: 214, anchor: "middle" },
      },
      {
        text: "Pods that request no GPU, such as the frontend, the operators, and the submitter, fit on any node with enough CPU and memory, such as a CPU node.",
        arrows: ["schedCpuL", "schedCpuR"],
        packets: [
          { arrow: "schedCpuL", label: "no GPU" },
          { arrow: "schedCpuR", label: "no GPU" },
        ],
        lights: CPU_POD_IDS,
        badge: [370, 160],
        also: [[456, 160]],
        label: { text: "no GPU", x: 413, y: 136, anchor: "middle" },
      },
      {
        text: "That includes a GPU node, unless the GPU nodes have a taint that these Pods don't tolerate. Clusters often taint their GPU nodes, or add a small CPU node pool, to keep the GPUs free for the Pods that need them.",
        arrows: ["anyNode"],
        badge: [620, 232],
        label: { text: "or on a GPU node", x: 630, y: 256 },
      },
      {
        text: "The control plane runs on its own nodes, apart from the tutorial's Pods. On AKS, EKS, and GKE, the cloud provider runs them.",
        lights: ["control"],
        badge: [172, 100],
      },
    ],
  },
  {
    id: "pod",
    group: "kubernetes",
    lens: "blue",
    label: "Pod",
    tip: "The smallest thing that Kubernetes runs: one or more containers that share a node and a network address. Each named box here is a Pod.",
    more: "Each row inside a Pod is a process, marked CPU or GPU. A Pod that requests a GPU gets that GPU to itself: the line under its GPU process leads to it.",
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
    keep: ["obj-dgd", "obj-rayjob", "obj-raycluster"],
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
        arrows: ["schedCpuL", "schedCpuR"],
        packets: [
          { arrow: "schedCpuL", label: "operator" },
          { arrow: "schedCpuR", label: "operator" },
        ],
        creates: ["op-kuberay", "op-dynamo"],
        badge: [370, 160],
        also: [[456, 160]],
        label: { text: "any node", x: 413, y: 136, anchor: "middle" },
      },
      {
        text: "Each operator watches the API server for its kinds of object.",
        arrows: ["watchRayJob", "watchDgd"],
        badge: [226, 126],
        also: [[720, 126]],
        label: { text: "watch", x: 238, y: 130 },
      },
      {
        text: "When one appears or changes, the operator creates or updates the objects that it describes, also through the API server.",
        arrows: ["createRayCluster", "createDgd"],
        badge: [296, 126],
        also: [[790, 126]],
        label: { text: "create", x: 308, y: 130 },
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
    keep: ["head", "w0", "w1"],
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
        badge: [24, 486],
      },
      {
        text: "The Ray head and both workers mount it at /data. Slime writes each weight update there, and the engines read it.",
        arrows: ["mountHead", "mountW0", "mountW1"],
        badge: [576, 472],
        also: [
          [114, 472],
          [738, 472],
        ],
        label: { text: "mount /data", x: 588, y: 476 },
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
    keep: ["volume"],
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
        badge: [720, 126],
        label: { text: "watches", x: 708, y: 130, anchor: "end" },
      },
      {
        text: "It creates a Pod for each component, the frontend, worker-0, and worker-1, through objects such as Deployments, plus their Services.",
        arrows: ["createDgd"],
        packets: [{ arrow: "createDgd", label: "3 Pods" }],
        badge: [790, 126],
        label: { text: "creates", x: 778, y: 130, anchor: "end" },
      },
      {
        text: "The scheduler puts each worker on a node with a free GPU, and the frontend on any node with room.",
        arrows: ["schedFrontend", "schedGpuR"],
        packets: [
          { arrow: "schedFrontend", label: "frontend" },
          { arrow: "schedGpuR", label: "workers" },
        ],
        creates: ["frontend", "w0", "w1"],
        badge: [456, 160],
        label: { text: "schedules", x: 444, y: 164, anchor: "end" },
      },
      {
        text: "Each worker mounts the shared volume and loads the model from /data onto its GPU.",
        arrows: ["load0", "load1"],
        packets: [
          { arrow: "load0", label: "model" },
          { arrow: "load1", label: "model" },
        ],
        lights: ["proc-sglang0", "proc-sglang1", "bay-r0", "bay-r2"],
        badge: [536.25, 470],
        also: [[697.25, 470]],
        label: { text: "loads the model", x: 616.75, y: 474, anchor: "middle" },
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
        badge: [226, 126],
        label: { text: "watches", x: 238, y: 130 },
      },
      {
        text: "It creates a RayCluster from the RayJob's spec, and then the RayCluster's head Pod.",
        arrows: ["createRayCluster"],
        packets: [{ arrow: "createRayCluster", label: "RayCluster" }],
        creates: ["obj-raycluster"],
        badge: [296, 126],
        label: { text: "creates", x: 308, y: 130 },
      },
      {
        text: "The scheduler puts the head Pod on a node with a free GPU, and Ray starts in it.",
        arrows: ["schedGpuL"],
        packets: [{ arrow: "schedGpuL", label: "head Pod" }],
        creates: ["head"],
        badge: [370, 160],
        label: { text: "schedules", x: 378, y: 164 },
      },
      {
        text: "When Ray is ready, KubeRay starts the submitter, a Kubernetes Job whose Pod submits Slime's training script to the head and streams its log.",
        arrows: ["submit"],
        packets: [{ arrow: "submit", label: "train.py" }],
        creates: ["submitter"],
        createsFirst: true,
        badge: [140, 228],
        label: { text: "ray job submit", x: 152, y: 232 },
      },
      {
        text: "60 seconds after the job ends, KubeRay deletes the RayCluster and its head Pod, which frees the GPU. The RayJob keeps the job's status, and the submitter Pod keeps the driver log. The DGD's Pods keep serving.",
        deletes: ["obj-raycluster", "head"],
        lights: ["frontend", "w0", "w1"],
        badge: [46, 266],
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
    keep: ["op-kuberay"],
    dim: true,
    steps: [
      {
        text: "KubeRay creates the RayCluster from the RayJob, then the head Pod that the RayCluster describes.",
        arrows: ["createRayCluster"],
        packets: [{ arrow: "createRayCluster", label: "RayCluster" }],
        creates: ["obj-raycluster"],
        badge: [296, 126],
        label: { text: "creates", x: 308, y: 130 },
      },
      {
        text: "The scheduler puts the head Pod on a node with a free GPU.",
        arrows: ["schedGpuL"],
        packets: [{ arrow: "schedGpuL", label: "head Pod" }],
        creates: ["head"],
        badge: [370, 160],
        label: { text: "schedules", x: 378, y: 164 },
      },
      {
        text: "Ray starts in the head Pod, including its dashboard and Jobs API on port 8265. Ray treats the Pod as one Ray node.",
        lights: ["proc-ray"],
        badge: [46, 266],
      },
      {
        text: "That's the whole Ray cluster, because this trainer needs one GPU. A bigger run adds a group of worker Pods, and Ray spreads the trainer across their GPUs.",
        lights: ["bay-l1", "bay-l2", "bay-l3"],
        badge: [112, 377],
        ghost: true,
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
      "volume",
    ],
    dim: true,
    steps: [
      {
        text: "The submitter sends the training script to the Jobs API in the head Pod, on port 8265.",
        arrows: ["submit"],
        packets: [{ arrow: "submit", label: "train.py" }],
        badge: [140, 228],
        label: { text: "ray job submit", x: 152, y: 232 },
      },
      {
        text: "Ray runs the script as the driver, on CPU. The driver starts Ray actors such as the Megatron-LM trainer, which gets the head's GPU.",
        lights: ["proc-slime", "proc-megatron", "bay-l0"],
        badge: [46, 266],
      },
      {
        text: "At startup, Slime reads /server_info from each engine on port 30000, and checks the engine's settings against the ones it would have launched the engine with.",
        arrows: ["control"],
        packets: [{ arrow: "control", label: "/server_info" }],
        lights: ["proc-sglang0", "proc-sglang1"],
        badge: [392, 304],
        label: { text: "/server_info", x: 356, y: 328 },
      },
      {
        text: "Each round, Slime sends the rollouts through the frontend, scores the answers, and trains on them. Select Rollouts to follow one request.",
        arrows: ["rollouts", "route0", "route1"],
        badge: [370, 250],
        label: { text: "rollouts :8000", x: 382, y: 254 },
      },
      {
        text: "After each training step, it syncs the new weights to both engines through the shared volume. Select Weight sync to follow one sync.",
        arrows: ["write", "control", "load0", "load1"],
        badge: [78, 470],
        also: [[616.75, 470]],
        label: { text: "weight sync", x: 88, y: 474 },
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
    keep: ["head", "proc-megatron", "w0", "w1", "proc-sidecar0", "proc-sidecar1"],
    dim: true,
    steps: [
      {
        text: "Slime sends each rollout request to the frontend's Service on port 8000, with the prompt as token IDs. A round has 64 requests: 8 samples for each of 8 prompts.",
        arrows: ["rollouts"],
        packets: [{ arrow: "rollouts", label: "prompt" }],
        lights: ["frontend"],
        badge: [370, 250],
        label: { text: "/generate", x: 382, y: 254 },
      },
      {
        text: "The frontend picks an engine for each request, round-robin, and sends it to that engine's Dynamo sidecar, which passes it to SGLang.",
        arrows: ["route0", "route1"],
        packets: [
          { arrow: "route0", label: "prompt" },
          { arrow: "route1", label: "prompt" },
        ],
        lights: ["proc-sglang0", "proc-sglang1"],
        badge: [576, 228],
        label: { text: "round-robin", x: 588, y: 248 },
      },
      {
        text: "The engine generates the answer on its GPU, and the sidecar streams the tokens back with their log-probabilities.",
        arrows: ["route0", "route1"],
        packets: [
          { arrow: "route0", label: "tokens", reverse: true },
          { arrow: "route1", label: "tokens", reverse: true },
        ],
        lights: ["frontend", "bay-r0", "bay-r2"],
        badge: [738, 257],
        label: { text: "tokens back", x: 726, y: 262, anchor: "end" },
      },
      {
        text: "The frontend streams them back to Slime, which scores each answer: 1 if the final answer is right, 0 if not. When all 64 are in, Megatron-LM trains on them.",
        arrows: ["rollouts"],
        packets: [{ arrow: "rollouts", label: "tokens", reverse: true }],
        lights: ["proc-slime", "proc-megatron"],
        badge: [430, 197],
        label: { text: "streams back", x: 430, y: 184, anchor: "middle" },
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
    lit: [
      "proc-slime",
      "proc-megatron",
      "volume",
      "file-weights",
      "file-ckpt",
      "proc-sglang0",
      "proc-sglang1",
      "bay-l0",
      "bay-r0",
      "bay-r2",
    ],
    keep: ["head", "w0", "w1"],
    dim: true,
    steps: [
      {
        text: "After each training step, Slime's Megatron-LM trainer saves the new weights from its GPU to /data/weight-updates as a full Hugging Face checkpoint, such as weight_v000002, about 1.2 GB for Qwen3-0.6B.",
        arrows: ["write"],
        packets: [{ arrow: "write", label: "v2" }],
        creates: ["file-ckpt"],
        lights: ["file-weights"],
        badge: [78, 470],
        label: { text: "write v2", x: 88, y: 474 },
      },
      {
        text: "Slime pauses generation on each engine, through the engine's own Service on port 30000. This control path doesn't go through the frontend.",
        arrows: ["control"],
        packets: [{ arrow: "control", label: "pause" }],
        badge: [392, 304],
        label: { text: "pause", x: 356, y: 328 },
      },
      {
        text: "It calls each engine's /update_weights_from_disk with the checkpoint's path.",
        arrows: ["control"],
        packets: [{ arrow: "control", label: "reload" }],
        badge: [428, 304],
        label: { text: "reload", x: 356, y: 343 },
      },
      {
        text: "Each engine reads the checkpoint from /data into its GPU's memory, in place of the old weights.",
        arrows: ["load0", "load1"],
        packets: [
          { arrow: "load0", label: "v2" },
          { arrow: "load1", label: "v2" },
        ],
        lights: ["proc-sglang0", "proc-sglang1"],
        badge: [536.25, 470],
        also: [[697.25, 470]],
        label: { text: "load v2", x: 616.75, y: 474, anchor: "middle" },
      },
      {
        text: "Slime resumes generation, and the next round's rollouts use the new weights. Then it deletes the checkpoint directory.",
        arrows: ["control"],
        packets: [{ arrow: "control", label: "resume" }],
        deletes: ["file-ckpt"],
        badge: [464, 304],
        label: { text: "resume", x: 356, y: 358 },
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

/**
 * Containers come into focus with what they hold: a node with its Pods, a
 * side with its nodes, and the engines' outline with the engines.
 */
const CONTAINS: ReadonlyArray<readonly [string, readonly string[]]> = [
  ["lane-l", ["submitter", "op-kuberay"]],
  ["lane-r", ["frontend", "op-dynamo"]],
  ["gpu-l", ["head", "bay-l0", "bay-l1", "bay-l2", "bay-l3"]],
  ["gpu-r", ["w0", "w1", "bay-r0", "bay-r1", "bay-r2", "bay-r3"]],
  ["engines", ["w0", "w1"]],
  ["group-l", ["lane-l", "gpu-l"]],
  ["group-r", ["lane-r", "gpu-r"]],
];

/** The step of Weight sync at which the engines load the new weights. */
const WEIGHTS_LOAD_STEP = 3;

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
  // create or delete. A step's lights join them once the path reaches it, and
  // containers join with what they hold.
  const usesEntry = steps.some((step) => step.arrows?.includes("entry"));
  const usesControl = steps.some((step) => step.arrows?.some((arrow) => CONTROL_ARROWS.has(arrow)));
  const focus = new Set<string>([
    ...(sel?.lit ?? []),
    ...(sel?.keep ?? []),
    ...steps.flatMap((step) => [...(step.creates ?? []), ...(step.deletes ?? [])]),
    ...steps.slice(0, Math.min(at, steps.length - 1) + 1).flatMap((step) => step.lights ?? []),
    ...(usesEntry ? ["you"] : []),
    ...(usesControl ? ["control"] : []),
  ]);
  for (const [container, parts] of CONTAINS) {
    if (parts.some((part) => focus.has(part))) focus.add(container);
  }
  // A selection that names some of a Pod's processes blurs that Pod's other processes.
  const named = new Set<string>([...(sel?.lit ?? []), ...(sel?.keep ?? [])]);
  const podsWithNamedProcs = new Set(
    PODS.filter((pod) => pod.procs.some((proc) => named.has(proc.id))).map((pod) => pod.id),
  );

  /**
   * Emphasis for one element: lit by the selection, pulsing as a packet
   * arrives, or blurred into the background. Files, GPUs, and processes
   * follow the volume, node, or Pod that holds them, so they only blur on
   * their own when `dimmable` says so.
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

  /** What a GPU shows: its job, or during Weight sync the version of the weights it holds. */
  const bayText = (bay: (typeof BAYS)[number]): { now: string; was?: string } => {
    if (selId !== "weights" || bay.role === "free") return { now: bay.label };
    if (bay.role === "training") return { now: "weights v2" };
    if (at < WEIGHTS_LOAD_STEP) return { now: "weights v1" };
    if (at === WEIGHTS_LOAD_STEP && current === WEIGHTS_LOAD_STEP) return { now: "weights v2", was: "weights v1" };
    return { now: "weights v2" };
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
          aria-label="The Slime tutorial on a Kubernetes cluster. In the background, the control plane runs on its own nodes and holds the API server, which stores the objects you apply. On the left, KubeRay's side has a CPU node with the RayJob's submitter Pod and the KubeRay operator, and a GPU node with the Ray head Pod, which runs the Slime driver and Ray on CPU and the Megatron-LM trainer on one of the node's four GPUs. On the right, Dynamo's side has a CPU node with the Dynamo frontend and the Dynamo operator, and a GPU node with two SGLang worker Pods, each on its own GPU. Slime sends rollout requests to the frontend on port 8000, which routes each one to an engine, and the tokens come back the same way. Slime controls each engine directly on port 30000. The trainer writes each weight update from its GPU to the shared slime-data volume, and the engines load it from there onto their GPUs."
        >
          <g className={`slclu-you${state("you")}`}>
            <title>You, running kubectl and Helm from outside the cluster.</title>
            <rect x={356} y={6} width={136} height={24} rx={7} />
            <text x={424} y={22} textAnchor="middle">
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
            <title>
              The control plane: the API server, the scheduler, and the built-in controllers. It runs on its own nodes,
              which the cloud provider runs on AKS, EKS, and GKE.
            </title>
            <rect className="slclu-box__bg" x={24} y={66} width={812} height={52} rx={10} />
            <text className="slclu-zone-label" x={38} y={84}>
              CONTROL PLANE
            </text>
            {[0, 1, 2].map((index) => (
              <g key={index} className="slclu-cpnode">
                <rect x={38 + index * 18} y={94} width={14} height={12} rx={2.5} />
                <line x1={41 + index * 18} y1={98} x2={49 + index * 18} y2={98} />
                <line x1={41 + index * 18} y1={102} x2={49 + index * 18} y2={102} />
              </g>
            ))}
            <text className="slclu-cpnote" x={96} y={104}>
              its own nodes
            </text>
            <rect className="slclu-sub" x={192} y={74} width={630} height={36} rx={8} />
            <text className="slclu-api" x={810} y={96.5} textAnchor="end">
              API server
            </text>
            {OBJECTS.map((object) => {
              const width = chipWidth(object.text);
              const x = object.cx - width / 2;
              return (
                <g key={object.id} className={`slclu-object slclu-own--${object.owner}${state(object.id)}`}>
                  <title>{object.title}</title>
                  <rect x={x} y={83} width={width} height={18} rx={5} />
                  <text x={object.cx} y={95.5} textAnchor="middle">
                    {object.text}
                  </text>
                </g>
              );
            })}
          </g>

          {SIDES.map((side) => (
            <g key={side.id}>
              <g className={`slclu-group slclu-own--${side.owner}${state(`group-${side.id}`)}`}>
                <rect
                  className="slclu-group__bg"
                  x={side.group.x}
                  y={side.group.y}
                  width={side.group.w}
                  height={side.group.h}
                  rx={14}
                />
                <text className="slclu-group__name" x={side.group.x + 14} y={side.group.y + 18}>
                  {side.name}
                  <tspan className="slclu-group__role" dx={6}>
                    {side.role}
                  </tspan>
                </text>
              </g>

              <g className={`slclu-box slclu-box--lane${state(`lane-${side.id}`)}`}>
                <title>
                  A node without GPUs, such as one in a CPU or system node pool. These Pods request no GPU, so any node
                  with room can run them.
                </title>
                <path className="slclu-box__bg" d={gappedRect(side.lane, 9, side.lane.x + 14 + LANE_LABEL_W)} />
                <text className="slclu-lane__label" x={side.lane.x + 10} y={side.lane.y + 3.5}>
                  CPU NODE
                </text>
              </g>

              <g className={`slclu-box slclu-box--gpu${state(`gpu-${side.id}`)}`}>
                <title>
                  A GPU node, drawn with four GPUs. The scheduler places each Pod that requests a GPU on a node with a free
                  one, so the Ray head and the workers can share a node or spread across several.
                </title>
                <rect
                  className="slclu-box__bg"
                  x={side.gpu.x}
                  y={side.gpu.y}
                  width={side.gpu.w}
                  height={side.gpu.h}
                  rx={11}
                />
                <text className="slclu-zone-label slclu-gpu-label" x={side.gpu.x + 12} y={side.gpu.y + 18}>
                  GPU NODE
                </text>
                {CONNECTORS.filter((connector) => connector.id.startsWith(`bay-${side.id}`)).map((connector) => (
                  <line
                    key={connector.id}
                    className={`slclu-conn slclu-conn--${connector.role}`}
                    x1={connector.x}
                    y1={connector.y}
                    x2={connector.x}
                    y2={BAY_Y}
                  />
                ))}
                {BAYS.filter((bay) => bay.side === side.id).map((bay) => {
                  const text = bayText(bay);
                  return (
                    <g key={bay.id} className={`slclu-bay slclu-bay--${bay.role}${state(bay.id, false)}`}>
                      <rect x={bay.x} y={BAY_Y} width={bay.w} height={BAY_H} rx={6} />
                      <text className="slclu-bay__index" x={bay.x + bay.w / 2} y={BAY_Y + 14} textAnchor="middle">
                        {`GPU ${bay.index}`}
                      </text>
                      {text.was ? (
                        <text
                          key={`was-${run}`}
                          className="slclu-bay__job slclu-bay__job--was"
                          x={bay.x + bay.w / 2}
                          y={BAY_Y + 30}
                          textAnchor="middle"
                        >
                          {text.was}
                        </text>
                      ) : null}
                      <text
                        key={`now-${text.now}-${text.was ? run : "still"}`}
                        className={`slclu-bay__job${text.was ? " slclu-bay__job--new" : ""}`}
                        x={bay.x + bay.w / 2}
                        y={BAY_Y + 30}
                        textAnchor="middle"
                      >
                        {text.now}
                      </text>
                    </g>
                  );
                })}
              </g>
            </g>
          ))}

          <g className={`slclu-box slclu-box--volume${state("volume")}`}>
            <rect className="slclu-box__bg" x={24} y={486} width={812} height={56} rx={12} />
            <text className="slclu-zone-label" x={38} y={505}>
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
                      <rect x={row.x} y={515} width={width} height={18} rx={5} />
                      <text x={row.x + 7} y={527.5}>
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

          <rect className={`slclu-engines${state("engines")}`} x={494} y={268} width={326} height={90} rx={11} />

          {PODS.map((pod) => {
            const rows = pod.compact ? ROWS.compact : ROWS.normal;
            return (
              <g
                key={pod.id}
                className={`slclu-pod slclu-own--${pod.owner}${pod.compact ? " slclu-pod--compact" : ""}${state(pod.id)}`}
              >
                <title>{`${pod.name} Pod. ${pod.detail}`}</title>
                <rect className="slclu-pod__halo" x={pod.x} y={pod.y} width={pod.w} height={pod.h} rx={9} />
                <rect className="slclu-pod__box" x={pod.x} y={pod.y} width={pod.w} height={pod.h} rx={9} />
                <text className="slclu-pod__name" x={pod.x + (pod.compact ? 8 : 10)} y={pod.y + (pod.compact ? 12.5 : 15)}>
                  {pod.name} Pod
                </text>
                {pod.procs.map((proc, index) => {
                  const y = pod.y + rows.start + index * 24;
                  const pad = (rows.rowH - rows.chipH) / 2;
                  return (
                    <g
                      key={proc.id}
                      className={`slclu-proc slclu-own--${proc.owner}${state(proc.id, podsWithNamedProcs.has(pod.id))}`}
                    >
                      <rect
                        className="slclu-proc__bg"
                        x={pod.x + 5}
                        y={y - pad}
                        width={pod.w - 10}
                        height={rows.rowH}
                        rx={5}
                      />
                      <rect
                        className="slclu-proc__lit"
                        x={pod.x + 5}
                        y={y - pad}
                        width={pod.w - 10}
                        height={rows.rowH}
                        rx={5}
                      />
                      <g className={`slclu-chip slclu-chip--${proc.on === "GPU" ? proc.role : "cpu"}`}>
                        <rect x={pod.x + rows.chipX} y={y} width={rows.chipW} height={rows.chipH} rx={4} />
                        <text
                          x={pod.x + rows.chipX + rows.chipW / 2}
                          y={y + rows.chipH / 2 + 3.4}
                          textAnchor="middle"
                        >
                          {proc.on}
                        </text>
                      </g>
                      <text className="slclu-proc__name" x={pod.x + rows.nameX} y={y + rows.chipH / 2 + 4}>
                        {proc.name}
                      </text>
                      {proc.note ? (
                        <text
                          className="slclu-proc__note"
                          x={pod.x + pod.w - 12}
                          y={y + rows.chipH / 2 + 4}
                          textAnchor="end"
                        >
                          {proc.note}
                        </text>
                      ) : null}
                    </g>
                  );
                })}
              </g>
            );
          })}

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
                      <path
                        className="slclu-ghost__box"
                        d={gappedRect(RAY_WORKER_GHOST, 9, RAY_WORKER_GHOST.x + 20 + GHOST_LABEL_W)}
                      />
                      <text className="slclu-ghost__name" x={RAY_WORKER_GHOST.x + 16} y={RAY_WORKER_GHOST.y + 3.5}>
                        Ray worker Pods, in a bigger run
                      </text>
                    </g>
                  ) : null}
                  {step.arrows?.map((id) => (
                    <g key={id} className={`slclu-arrow${ARROWS[id].dashed ? " slclu-arrow--dashed" : ""}`}>
                      <path d={DRAWN[id].d} pathLength={ARROWS[id].dashed ? undefined : 1} />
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
          <svg className="slclu-key-line slclu-key-line--dotted" viewBox="0 0 22 10" aria-hidden="true">
            <path d="M1 5H15" />
            <polygon points="21,5 14,1.5 14,8.5" />
          </svg>
          operator manages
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
                  Each box with a name is a Pod, colored by who runs it, and each row inside a Pod is a process. A Pod
                  that needs a GPU runs on a GPU node and gets one of its GPUs; the rest need no GPU, so any node can run
                  them. Solid arrows carry data and dashed arrows carry control. Select a term or a flow to bring its
                  parts forward and play its path step by step.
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
