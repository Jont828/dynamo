/*
 * SPDX-FileCopyrightText: Copyright (c) 2025-2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
 * SPDX-License-Identifier: Apache-2.0
 *
 * SlimeClusterMap — where each part of the Slime tutorial runs on a
 * Kubernetes cluster, what the overlapping terms mean, and how each object
 * moves through the cluster.
 *
 * The diagram shows the control plane (the API server and the scheduler), a
 * CPU node, a GPU node, and the shared volume. Each named box is a Pod, and
 * each row inside a Pod is a process with a CPU or GPU chip. The operators sit
 * on the CPU node because Helm installs them as ordinary Pods; only the API
 * server and the scheduler belong to the control plane.
 *
 * The term buttons show a short definition on hover or keyboard focus. A click
 * or tap selects a term: the diagram highlights what the term covers and draws
 * its path through the cluster as numbered arrows, each with a verb, and the
 * panel below lists the same steps. Hovering, focusing, or clicking a step
 * isolates its arrows.
 *
 * Its Pods follow the Slime tutorial pages: one frontend and two SGLang worker
 * Pods from the DGD, and a head-only Ray cluster plus the submitter from the
 * RayJob. Keep them in step with the tutorial.
 *
 * WHY "use client": it keeps the selected term, the selected step, and the
 * tooltip position. The server renders the diagram with no term selected.
 *
 * The CSS lives in SlimeClusterMapStyles.tsx, where check_style_components.py
 * guards it. The page-usage example is in README.md.
 */
"use client";

import { type CSSProperties, type ReactNode, useId, useRef, useState } from "react";

import { SlimeClusterMapStyles } from "./SlimeClusterMapStyles";

type TermId =
  | "cluster"
  | "control"
  | "node"
  | "pod"
  | "operator"
  | "pvc"
  | "dgd"
  | "rayjob"
  | "raycluster"
  | "rayjobscript";
type Group = "kubernetes" | "dynamo" | "ray";
type Owner = "dynamo" | "kuberay";
type Pt = readonly [number, number];

type Proc = { id: string; name: string; on: "CPU" | "GPU"; role?: "training" | "inference" };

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

const PODS: readonly Pod[] = [
  {
    id: "op-dynamo",
    x: 38,
    y: 222,
    w: 132,
    h: 46,
    owner: "dynamo",
    name: "dynamo-operator",
    detail:
      "Installed once per cluster by the dynamo-platform Helm chart. Watches DynamoGraphDeployments. Requests no GPU, so it can run on any node.",
    procs: [{ id: "proc-op-dynamo", name: "operator", on: "CPU" }],
  },
  {
    id: "op-kuberay",
    x: 178,
    y: 222,
    w: 132,
    h: 46,
    owner: "kuberay",
    name: "kuberay-operator",
    detail:
      "Installed once per cluster by the kuberay-operator Helm chart. Watches RayJobs and RayClusters. Requests no GPU, so it can run on any node.",
    procs: [{ id: "proc-op-kuberay", name: "operator", on: "CPU" }],
  },
  {
    id: "frontend",
    x: 38,
    y: 276,
    w: 180,
    h: 46,
    owner: "dynamo",
    name: "frontend",
    detail: "dynamo-frontend image. Serves rollout requests on port 8000. Requests no GPU, so it can run on any node.",
    procs: [{ id: "proc-frontend", name: "Dynamo frontend", on: "CPU" }],
  },
  {
    id: "submitter",
    x: 38,
    y: 330,
    w: 180,
    h: 46,
    owner: "kuberay",
    name: "submitter",
    detail:
      "A Kubernetes Job that KubeRay starts once Ray is ready. Runs ray job submit and streams the driver log. Requests no GPU.",
    procs: [{ id: "proc-submit", name: "ray job submit", on: "CPU" }],
  },
  {
    id: "head",
    x: 354,
    y: 280,
    w: 149,
    h: 90,
    owner: "kuberay",
    name: "Ray head",
    detail: "Slime image. Requests 1 GPU, 16 CPUs, and 200 GiB of memory, and mounts /data.",
    procs: [
      { id: "proc-slime", name: "Slime driver", on: "CPU" },
      { id: "proc-megatron", name: "Megatron-LM", on: "GPU", role: "training" },
      { id: "proc-ray", name: "Ray runtime", on: "CPU" },
    ],
  },
  {
    id: "w0",
    x: 513,
    y: 280,
    w: 149,
    h: 68,
    owner: "dynamo",
    name: "worker-0",
    detail: "sglang-runtime image. Requests 1 GPU, serves the SGLang API on port 30000, and mounts /data.",
    procs: [
      { id: "proc-sglang0", name: "SGLang engine", on: "GPU", role: "inference" },
      { id: "proc-sidecar0", name: "Dynamo sidecar", on: "CPU" },
    ],
  },
  {
    id: "w1",
    x: 672,
    y: 280,
    w: 149,
    h: 68,
    owner: "dynamo",
    name: "worker-1",
    detail: "sglang-runtime image. Requests 1 GPU, serves the SGLang API on port 30000, and mounts /data.",
    procs: [
      { id: "proc-sglang1", name: "SGLang engine", on: "GPU", role: "inference" },
      { id: "proc-sidecar1", name: "Dynamo sidecar", on: "CPU" },
    ],
  },
];

const POD_IDS = PODS.map((pod) => pod.id);

/** The objects in the API server that the terms refer to. */
const OBJECTS: ReadonlyArray<{ id: string; text: string; x: number; title: string }> = [
  { id: "obj-pvc", text: "PVC", x: 50, title: "The slime-data PersistentVolumeClaim, from Installation." },
  { id: "obj-dgd", text: "DGD", x: 110, title: "The slime-sglang DynamoGraphDeployment, from Serve Inference." },
  { id: "obj-rayjob", text: "RayJob", x: 180, title: "The RayJob, from Train." },
  { id: "obj-raycluster", text: "RayCluster", x: 238, title: "The RayCluster that KubeRay creates from the RayJob." },
];

const DIMMABLE = new Set<string>([...POD_IDS, ...OBJECTS.map((object) => object.id)]);

/** GPU slots on the GPU node: the trainer's, the two engines', and the free ones. */
const GPU_SLOTS = ["training", "inference", "inference", "free", "free", "free", "free", "free"] as const;

type ArrowId =
  | "entry"
  | "watchDgd"
  | "createDgd"
  | "watchRayJob"
  | "createRayCluster"
  | "schedHead"
  | "schedW0"
  | "schedW1"
  | "schedFrontend"
  | "schedGpuNode"
  | "schedCpuNode"
  | "anyNode"
  | "rayWorker"
  | "submit"
  | "rollouts"
  | "route0"
  | "route1"
  | "writeWeights"
  | "load0"
  | "load1"
  | "mountHead"
  | "mountW0"
  | "mountW1";

type ArrowSpec = { points: readonly Pt[]; both?: boolean; dashed?: boolean };

/**
 * Every arrow that a path can draw, as a polyline. The control plane sits on
 * top, the CPU node on the left, and the GPU node on the right, so arrows from
 * the scheduler drop straight onto the GPU Pods, and arrows between the two
 * nodes run through the channel at x = 334.
 */
const ARROWS: Record<ArrowId, ArrowSpec> = {
  entry: { points: [[280, 30], [280, 96]] },
  watchDgd: { points: [[126.5, 142], [126.5, 222]] },
  createDgd: { points: [[158, 222], [158, 150]] },
  watchRayJob: { points: [[206, 142], [206, 222]] },
  createRayCluster: { points: [[276.5, 222], [276.5, 142]] },
  schedHead: { points: [[440, 150], [440, 280]] },
  schedW0: { points: [[600, 150], [600, 280]] },
  schedW1: { points: [[760, 150], [760, 280]] },
  schedFrontend: { points: [[356, 150], [356, 168], [334, 168], [334, 299], [218, 299]] },
  schedGpuNode: { points: [[600, 150], [600, 194]] },
  schedCpuNode: { points: [[356, 150], [356, 168], [300, 168], [300, 194]] },
  anyNode: { points: [[218, 288], [334, 288], [334, 251], [513, 251]], dashed: true },
  rayWorker: { points: [[470, 280], [470, 251], [513, 251]], dashed: true },
  submit: { points: [[218, 354], [354, 354]] },
  rollouts: { points: [[218, 310], [354, 310]], both: true },
  route0: { points: [[218, 288], [334, 288], [334, 250], [570, 250], [570, 280]] },
  route1: { points: [[218, 288], [334, 288], [334, 250], [730, 250], [730, 280]] },
  writeWeights: { points: [[428.5, 370], [428.5, 414]] },
  load0: { points: [[480, 370], [480, 382], [560, 382], [560, 348]] },
  load1: { points: [[480, 370], [480, 382], [700, 382], [700, 348]] },
  mountHead: { points: [[428.5, 370], [428.5, 414]] },
  mountW0: { points: [[587.5, 348], [587.5, 414]] },
  mountW1: { points: [[746.5, 348], [746.5, 414]] },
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

/** The arrow's line, stopped short of each arrowhead, and the arrowheads. */
function drawArrow(spec: ArrowSpec): { d: string; heads: string[] } {
  const points: Pt[] = [...spec.points];
  const last = points.length - 1;
  const heads = [headPoints(spec.points[last], spec.points[last - 1])];
  points[last] = towards(spec.points[last], spec.points[last - 1], HEAD_LENGTH - 1);
  if (spec.both) {
    heads.push(headPoints(spec.points[0], spec.points[1]));
    points[0] = towards(spec.points[0], spec.points[1], HEAD_LENGTH - 1);
  }
  return { d: linePath(points), heads };
}

const DRAWN = Object.fromEntries(
  (Object.keys(ARROWS) as ArrowId[]).map((id) => [id, drawArrow(ARROWS[id])]),
) as Record<ArrowId, { d: string; heads: string[] }>;

type GhostId = "frontend" | "rayworker";

/** Dashed Pods that show where a Pod could also go. They aren't in the tutorial. */
const GHOSTS: Record<GhostId, { name: string; on: "CPU" | "GPU"; proc: string }> = {
  frontend: { name: "frontend Pod", on: "CPU", proc: "could run here" },
  rayworker: { name: "Ray worker Pod", on: "GPU", proc: "in bigger runs" },
};

const GHOST_BOX = { x: 513, y: 228, w: 149, h: 46 };

type Step = {
  text: ReactNode;
  arrows?: readonly ArrowId[];
  /** Where the step's number sits in the diagram. */
  badge: Pt;
  /** More copies of the number, for a step whose arrows are apart. */
  also?: readonly Pt[];
  label?: { text: string; x: number; y: number; anchor?: "start" | "end" };
  ghost?: GhostId;
};

type Term = {
  id: TermId;
  group: Group;
  label: string;
  /** The short definition, in the tooltip and at the top of the panel. */
  tip: string;
  /** More context, in the panel only. */
  more?: ReactNode;
  lit: readonly string[];
  /** Kept at full strength although not lit, because the path uses them. */
  keep?: readonly string[];
  /** Dim every other Pod and object. */
  dim: boolean;
  steps?: readonly Step[];
};

const ENTRY_BADGE: Pt = [280, 54];
const entryLabel = (text: string) => ({ text, x: 294, y: 58 });
const MOUNT_LABEL = { text: "mount /data", x: 596, y: 400 };

const TERMS: readonly Term[] = [
  {
    id: "cluster",
    group: "kubernetes",
    label: "Cluster",
    tip: "All the machines, called nodes, that one Kubernetes control plane manages. The whole tutorial runs in one cluster.",
    lit: ["frame"],
    dim: false,
    steps: [
      {
        text: "You reach the cluster only through its API server: kubectl apply and helm install both send objects there.",
        arrows: ["entry"],
        badge: ENTRY_BADGE,
        label: entryLabel("kubectl · helm"),
      },
    ],
  },
  {
    id: "control",
    group: "kubernetes",
    label: "Control plane",
    tip: "The part of Kubernetes that stores every object and decides where each Pod runs: the API server, the scheduler, and the built-in controllers. The tutorial's Pods don't run on it.",
    more: (
      <>
        On AKS, EKS, and GKE, the cloud provider runs the control plane, so <code>kubectl get nodes</code> doesn't list
        it. A self-managed cluster runs it on control-plane nodes, with a taint that keeps other Pods off them.
      </>
    ),
    lit: ["control"],
    dim: false,
    steps: [
      {
        text: "kubectl and Helm send each object to the API server, which stores it.",
        arrows: ["entry"],
        badge: ENTRY_BADGE,
        label: entryLabel("kubectl · helm"),
      },
      {
        text: "For each new Pod, the scheduler picks a node with room for the CPU, memory, and GPUs that the Pod requests.",
        arrows: ["schedCpuNode", "schedGpuNode"],
        badge: [600, 172],
        label: { text: "assigns each Pod a node", x: 612, y: 176 },
      },
      {
        text: "The kubelet, an agent on every node, starts the containers of each Pod assigned to its node.",
        badge: [24, 194],
        also: [[340, 194]],
      },
    ],
  },
  {
    id: "node",
    group: "kubernetes",
    label: "Node",
    tip: "One machine in the cluster, usually a VM. A GPU node has GPUs; a CPU node has none.",
    lit: ["node-cpu", "node-gpu"],
    dim: false,
    steps: [
      {
        text: "The scheduler puts each Pod that requests a GPU, here the Ray head and both workers, on a node with a free GPU.",
        arrows: ["schedGpuNode"],
        badge: [600, 172],
        label: { text: "Pods that need a GPU", x: 612, y: 176 },
      },
      {
        text: "Pods that request no GPU, such as the frontend and the operators, fit on any node with enough CPU and memory.",
        arrows: ["schedCpuNode"],
        badge: [328, 168],
        label: { text: "Pods without GPUs", x: 288, y: 172, anchor: "end" },
      },
      {
        text: "That includes a GPU node, unless the GPU nodes have a taint that these Pods don't tolerate. Clusters often taint their GPU nodes, or add a small CPU node pool, to keep the GPUs free for the Pods that need them.",
        arrows: ["anyNode"],
        badge: [480, 251],
        label: { text: "or on a GPU node", x: 346, y: 243 },
        ghost: "frontend",
      },
    ],
  },
  {
    id: "pod",
    group: "kubernetes",
    label: "Pod",
    tip: "The smallest thing that Kubernetes runs: one or more containers that share a node and a network address. Each named box here is a Pod.",
    more: "Each row inside a Pod is a process, marked CPU or GPU. A Pod that requests a GPU gets that GPU to itself.",
    lit: POD_IDS,
    dim: false,
  },
  {
    id: "operator",
    group: "kubernetes",
    label: "Operator",
    tip: "A program, running in an ordinary Pod, that watches for one kind of object and creates what the object describes. The Dynamo operator handles DGDs, and KubeRay handles RayJobs and RayClusters.",
    lit: ["op-dynamo", "op-kuberay"],
    keep: ["obj-dgd", "obj-rayjob", "obj-raycluster"],
    dim: true,
    steps: [
      {
        text: "helm install sends each operator's Deployment and custom resource definitions to the API server, once per cluster.",
        arrows: ["entry"],
        badge: ENTRY_BADGE,
        label: entryLabel("helm install"),
      },
      {
        text: "The scheduler places the operator Pods on any node with room, like other Pods. They don't run on the control plane: an operator is cluster-wide because it watches every namespace, not because of where it runs.",
        badge: [38, 222],
      },
      {
        text: "Each operator watches the API server for its kinds of object.",
        arrows: ["watchDgd", "watchRayJob"],
        badge: [126.5, 176],
        also: [[206, 176]],
        label: { text: "watch", x: 114, y: 180, anchor: "end" },
      },
      {
        text: "When one appears or changes, the operator creates or updates the objects that it describes, also through the API server.",
        arrows: ["createDgd", "createRayCluster"],
        badge: [276.5, 176],
        also: [[158, 176]],
        label: { text: "create", x: 288, y: 180 },
      },
    ],
  },
  {
    id: "pvc",
    group: "kubernetes",
    label: "PVC",
    tip: "A PersistentVolumeClaim, a request for storage that Pods can mount. This one is ReadWriteMany, so Pods on different nodes can mount it at the same time.",
    lit: ["obj-pvc", "volume"],
    keep: ["head", "w0", "w1"],
    dim: true,
    steps: [
      {
        text: "You apply the slime-data claim in Installation.",
        arrows: ["entry"],
        badge: ENTRY_BADGE,
        label: entryLabel("kubectl apply"),
      },
      {
        text: "The StorageClass's provisioner creates a volume for the claim. The setup Job then fills it with the model and the dataset, and exits.",
        badge: [24, 414],
      },
      {
        text: "The Ray head and both workers mount it at /data. Slime writes each weight update there, and the engines read it.",
        arrows: ["mountHead", "mountW0", "mountW1"],
        badge: [587.5, 403],
        label: MOUNT_LABEL,
      },
    ],
  },
  {
    id: "dgd",
    group: "dynamo",
    label: "DynamoGraphDeployment",
    tip: "Dynamo's object for an inference deployment, here one frontend and two SGLang workers. The Dynamo operator keeps their Pods running until you delete it.",
    lit: ["obj-dgd", "op-dynamo", "frontend", "w0", "w1"],
    dim: true,
    steps: [
      {
        text: "kubectl apply sends the DGD to the API server, which stores it.",
        arrows: ["entry"],
        badge: ENTRY_BADGE,
        label: entryLabel("kubectl apply"),
      },
      {
        text: "The Dynamo operator sees the new DGD.",
        arrows: ["watchDgd"],
        badge: [126.5, 176],
        label: { text: "watches", x: 114, y: 180, anchor: "end" },
      },
      {
        text: "It creates a Pod for each component, the frontend, worker-0, and worker-1, through objects such as Deployments, plus their Services.",
        arrows: ["createDgd"],
        badge: [158, 176],
        label: { text: "creates Pods", x: 170, y: 180 },
      },
      {
        text: "The scheduler puts each worker on a node with a free GPU, and the frontend on any node with room.",
        arrows: ["schedFrontend", "schedW0", "schedW1"],
        badge: [600, 176],
        label: { text: "assigns nodes", x: 612, y: 180 },
      },
      {
        text: "Each worker mounts the shared volume and loads the model from /data.",
        arrows: ["mountW0", "mountW1"],
        badge: [587.5, 403],
        label: MOUNT_LABEL,
      },
    ],
  },
  {
    id: "rayjob",
    group: "ray",
    label: "RayJob",
    tip: "KubeRay's object for one run: the Ray cluster to create, the command to run on it, and what to do when the command ends.",
    lit: ["obj-rayjob", "obj-raycluster", "op-kuberay", "head", "submitter"],
    dim: true,
    steps: [
      {
        text: "kubectl apply sends the RayJob to the API server.",
        arrows: ["entry"],
        badge: ENTRY_BADGE,
        label: entryLabel("kubectl apply"),
      },
      {
        text: "The KubeRay operator sees the new RayJob.",
        arrows: ["watchRayJob"],
        badge: [206, 176],
        label: { text: "watches", x: 194, y: 180, anchor: "end" },
      },
      {
        text: "It creates a RayCluster from the RayJob's spec, and then the RayCluster's head Pod.",
        arrows: ["createRayCluster"],
        badge: [276.5, 176],
        label: { text: "creates RayCluster", x: 288, y: 180 },
      },
      {
        text: "The scheduler puts the head Pod on a node with a free GPU, and Ray starts in it.",
        arrows: ["schedHead"],
        badge: [440, 176],
        label: { text: "assigns a GPU node", x: 452, y: 180 },
      },
      {
        text: "When Ray is ready, KubeRay starts the submitter, a Kubernetes Job whose Pod submits Slime's training script to the head and streams its log.",
        arrows: ["submit"],
        badge: [290, 354],
        label: { text: "ray job submit", x: 226, y: 371 },
      },
      {
        text: "60 seconds after the job ends, KubeRay deletes the RayCluster and its head Pod. The RayJob keeps the job's status, and the submitter Pod keeps the driver log.",
        badge: [315, 124],
      },
    ],
  },
  {
    id: "raycluster",
    group: "ray",
    label: "RayCluster",
    tip: "KubeRay's object for one Ray cluster: a head Pod plus optional groups of worker Pods, which Ray calls its nodes. Here the RayJob creates it, with only a head Pod.",
    lit: ["obj-raycluster", "head"],
    keep: ["op-kuberay"],
    dim: true,
    steps: [
      {
        text: "KubeRay creates the RayCluster from the RayJob, then the head Pod that the RayCluster describes.",
        arrows: ["createRayCluster"],
        badge: [276.5, 176],
        label: { text: "creates", x: 288, y: 180 },
      },
      {
        text: "The scheduler puts the head Pod on a node with a free GPU.",
        arrows: ["schedHead"],
        badge: [440, 176],
        label: { text: "assigns a GPU node", x: 452, y: 180 },
      },
      {
        text: "Ray starts in the head Pod, including its dashboard and Jobs API on port 8265. Ray treats the Pod as one Ray node.",
        badge: [354, 280],
      },
      {
        text: "That's the whole Ray cluster, because this trainer needs one GPU. A bigger run adds a group of worker Pods, and Ray spreads the trainer across their GPUs.",
        arrows: ["rayWorker"],
        badge: [513, 228],
        ghost: "rayworker",
      },
    ],
  },
  {
    id: "rayjobscript",
    group: "ray",
    label: "Ray job",
    tip: "The program that runs on a Ray cluster, here Slime's train.py. The RayJob object is how you ask KubeRay to run it.",
    lit: ["proc-slime", "proc-megatron"],
    keep: ["head", "submitter", "frontend", "w0", "w1"],
    dim: true,
    steps: [
      {
        text: "The submitter sends the training script to the Jobs API in the head Pod, on port 8265.",
        arrows: ["submit"],
        badge: [290, 354],
        label: { text: "ray job submit", x: 226, y: 371 },
      },
      {
        text: "Ray runs the script as the driver, on CPU. The driver starts Ray actors such as the Megatron-LM trainer, which gets the head's GPU.",
        badge: [354, 280],
      },
      {
        text: "Slime sends rollout requests to the frontend on port 8000, and the generated tokens come back the same way.",
        arrows: ["rollouts"],
        badge: [290, 310],
        label: { text: "rollouts :8000", x: 226, y: 327 },
      },
      {
        text: "The frontend routes each request to an engine.",
        arrows: ["route0", "route1"],
        badge: [450, 250],
        label: { text: "routes requests", x: 462, y: 244 },
      },
      {
        text: "After each training step, Slime writes the new weights to /data.",
        arrows: ["writeWeights"],
        badge: [428.5, 403],
        label: { text: "writes weights", x: 441, y: 406 },
      },
      {
        text: "Then it has each engine load them, through the engine's Service on port 30000.",
        arrows: ["load0", "load1"],
        badge: [520, 382],
        label: { text: "load weights", x: 596, y: 373 },
      },
    ],
  },
];

const GROUPS: ReadonlyArray<{ id: Group; label: string }> = [
  { id: "kubernetes", label: "Kubernetes" },
  { id: "dynamo", label: "Dynamo" },
  { id: "ray", label: "Ray" },
];

const TIP_WIDTH = 300;

type TipState = { id: TermId; left: number; top: number; width: number; caret: number };

const chipWidth = (text: string) => Math.round(text.length * 6.3 + 14);

const delay = (index: number) => ({ "--slclu-delay": `${index * 0.5}s` }) as CSSProperties;

export function SlimeClusterMap() {
  const rootRef = useRef<HTMLDivElement>(null);
  const tipId = useId();
  const [termId, setTermId] = useState<TermId | null>(null);
  const [pinnedStep, setPinnedStep] = useState<number | null>(null);
  const [hoveredStep, setHoveredStep] = useState<number | null>(null);
  const [tip, setTip] = useState<TipState | null>(null);

  const term = TERMS.find((entry) => entry.id === termId) ?? null;
  const tipTerm = TERMS.find((entry) => entry.id === tip?.id) ?? null;
  const activeStep = hoveredStep ?? pinnedStep;
  const youLit = term?.steps?.some((step) => step.arrows?.includes("entry")) ?? false;

  const state = (id: string) => {
    if (!term) return "";
    if (term.lit.includes(id)) return " is-lit";
    if (term.keep?.includes(id)) return "";
    return term.dim && DIMMABLE.has(id) ? " is-dim" : "";
  };

  const stepState = (index: number) => {
    if (activeStep === null) return "";
    return index === activeStep ? " is-active" : " is-faded";
  };

  const select = (id: TermId | null) => {
    setTermId(id);
    setPinnedStep(null);
    setHoveredStep(null);
    setTip(null);
  };

  const showTip = (id: TermId, button: HTMLElement) => {
    const root = rootRef.current;
    if (!root) return;
    const box = root.getBoundingClientRect();
    const rect = button.getBoundingClientRect();
    const width = Math.min(TIP_WIDTH, box.width);
    const center = rect.left - box.left + rect.width / 2;
    const left = Math.max(0, Math.min(center - width / 2, box.width - width));
    setTip({ id, left, top: rect.bottom - box.top + 8, width, caret: center - left });
  };

  return (
    <div ref={rootRef} className={`slclu not-prose${term ? ` slclu--${term.group}` : ""}`}>
      <SlimeClusterMapStyles />

      <div className="slclu-terms" role="group" aria-label="Terms">
        {GROUPS.map((group) => (
          <div key={group.id} className={`slclu-terms__group slclu-terms__group--${group.id}`}>
            <span className="slclu-terms__label">{group.label}</span>
            {TERMS.filter((entry) => entry.group === group.id).map((entry) => (
              <button
                key={entry.id}
                type="button"
                className="slclu-term"
                aria-pressed={termId === entry.id}
                aria-describedby={tip?.id === entry.id ? tipId : undefined}
                onMouseEnter={(event) => showTip(entry.id, event.currentTarget)}
                onMouseLeave={() => setTip(null)}
                onFocus={(event) => showTip(entry.id, event.currentTarget)}
                onBlur={() => setTip(null)}
                onKeyDown={(event) => {
                  if (event.key === "Escape") setTip(null);
                }}
                onClick={() => select(termId === entry.id ? null : entry.id)}
              >
                {entry.label}
              </button>
            ))}
          </div>
        ))}
      </div>

      {tip && tipTerm ? (
        <div
          className={`slclu-tip slclu-tip--${tipTerm.group}`}
          role="tooltip"
          id={tipId}
          style={{ left: tip.left, top: tip.top, width: tip.width, "--slclu-caret": `${tip.caret}px` } as CSSProperties}
        >
          <span className="slclu-tip__term">{tipTerm.label}</span>
          {tipTerm.tip}
        </div>
      ) : null}

      <div className="slclu-stage">
        <svg
          className="slclu-svg"
          viewBox="0 0 860 496"
          role="img"
          aria-label="A Kubernetes cluster. The control plane holds the API server, which stores the objects you apply, and the scheduler, which assigns each Pod to a node. A CPU node runs the Dynamo and KubeRay operator Pods, the Dynamo frontend Pod, and the RayJob's submitter Pod. A GPU node runs the Ray head Pod, with the Slime driver and Ray on CPU and Megatron-LM on one GPU, and two SGLang worker Pods with one GPU each. The Ray head and both workers mount a shared volume at /data."
        >
          <g className={`slclu-you${youLit ? " is-lit" : ""}`}>
            <title>You, running kubectl and Helm from outside the cluster.</title>
            <rect x={212} y={6} width={136} height={24} rx={7} />
            <text x={280} y={22} textAnchor="middle">
              {">_ kubectl · helm"}
            </text>
          </g>

          <rect className={`slclu-frame${state("frame")}`} x={8} y={40} width={844} height={448} rx={16} />
          <text className="slclu-zone-label" x={24} y={58}>
            KUBERNETES CLUSTER
          </text>

          <g className={`slclu-box slclu-box--control${state("control")}`}>
            <rect className="slclu-box__bg" x={24} y={68} width={812} height={90} rx={12} />
            <text className="slclu-zone-label" x={38} y={86}>
              CONTROL PLANE
            </text>
            <text className="slclu-note" x={822} y={86} textAnchor="end">
              run by the cloud provider on AKS, EKS, and GKE
            </text>
            <rect className="slclu-sub" x={38} y={96} width={288} height={54} rx={9} />
            <text className="slclu-box__title" x={50} y={114}>
              API server
            </text>
            {OBJECTS.map((object) => {
              const width = chipWidth(object.text);
              return (
                <g key={object.id} className={`slclu-object${state(object.id)}`}>
                  <title>{object.title}</title>
                  <rect x={object.x} y={124} width={width} height={18} rx={5} />
                  <text x={object.x + width / 2} y={136.5} textAnchor="middle">
                    {object.text}
                  </text>
                </g>
              );
            })}
            <rect className="slclu-sub" x={342} y={96} width={480} height={54} rx={9} />
            <text className="slclu-box__title" x={356} y={116}>
              scheduler
            </text>
            <text className="slclu-sub__text" x={356} y={136}>
              picks a node for each new Pod
            </text>
          </g>

          <g className={`slclu-box slclu-box--node${state("node-cpu")}`}>
            <title>
              A node without GPUs, such as a node in a CPU or system node pool. The Pods drawn here request no GPU, so the
              scheduler could also place them on a GPU node.
            </title>
            <rect className="slclu-box__bg" x={24} y={194} width={300} height={198} rx={12} />
            <text className="slclu-zone-label" x={38} y={212}>
              CPU NODE
            </text>
          </g>

          <g className={`slclu-box slclu-box--node${state("node-gpu")}`}>
            <title>
              A node with GPUs. The scheduler places the Pods that request a GPU on nodes like this one, and can spread
              them across several.
            </title>
            <rect className="slclu-box__bg" x={340} y={194} width={496} height={198} rx={12} />
            <text className="slclu-zone-label" x={354} y={212}>
              GPU NODE
            </text>
            <g className="slclu-gpus">
              <title>This node has 8 GPUs. The tutorial uses 3: one for the trainer and one for each engine.</title>
              {GPU_SLOTS.map((slot, index) => (
                <rect
                  key={index}
                  className={`slclu-gpu slclu-gpu--${slot}`}
                  x={620 + index * 14}
                  y={203}
                  width={10}
                  height={10}
                  rx={2}
                />
              ))}
            </g>
          </g>

          <g className="slclu-mounts">
            {(["mountHead", "mountW0", "mountW1"] as const).map((id) => (
              <g key={id}>
                <path d={DRAWN[id].d} />
                <polygon points={DRAWN[id].heads[0]} />
              </g>
            ))}
            <text x={MOUNT_LABEL.x} y={MOUNT_LABEL.y}>
              {MOUNT_LABEL.text}
            </text>
          </g>

          <g className={`slclu-box slclu-box--volume${state("volume")}`}>
            <rect className="slclu-box__bg" x={24} y={414} width={812} height={58} rx={12} />
            <text className="slclu-zone-label" x={38} y={434}>
              SHARED VOLUME · slime-data PVC · ReadWriteMany
            </text>
            {["models/Qwen3-0.6B/", "datasets/gsm8k/", "weight-updates/"].reduce<{ x: number; nodes: ReactNode[] }>(
              (row, file) => {
                const width = chipWidth(file);
                row.nodes.push(
                  <g key={file} className="slclu-file">
                    <rect x={row.x} y={444} width={width} height={18} rx={5} />
                    <text x={row.x + 7} y={456.5}>
                      {file}
                    </text>
                  </g>,
                );
                row.x += width + 8;
                return row;
              },
              { x: 38, nodes: [] },
            ).nodes}
          </g>

          <g className="slclu-entry">
            <path d={DRAWN.entry.d} />
            <polygon points={DRAWN.entry.heads[0]} />
          </g>

          {PODS.map((pod) => (
            <g key={pod.id} className={`slclu-pod slclu-pod--${pod.owner}${state(pod.id)}`}>
              <title>{`${pod.name} Pod. ${pod.detail}`}</title>
              <rect className="slclu-pod__halo" x={pod.x} y={pod.y} width={pod.w} height={pod.h} rx={9} />
              <rect className="slclu-pod__box" x={pod.x} y={pod.y} width={pod.w} height={pod.h} rx={9} />
              <text className="slclu-pod__name" x={pod.x + 10} y={pod.y + 15}>
                {pod.name} Pod
              </text>
              {pod.procs.map((proc, index) => {
                const y = pod.y + 22 + index * 22;
                return (
                  <g key={proc.id} className={`slclu-proc${state(proc.id)}`}>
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
                  </g>
                );
              })}
            </g>
          ))}

          {term?.steps ? (
            <g key={term.id} className="slclu-flow" aria-hidden="true">
              {term.steps.map((step, index) => (
                <g key={index} className={`slclu-flow__step${stepState(index)}`} style={delay(index)}>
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
                      <text className="slclu-ghost__name" x={GHOST_BOX.x + 10} y={GHOST_BOX.y + 15}>
                        {GHOSTS[step.ghost].name}
                      </text>
                      <rect
                        className="slclu-ghost__chip"
                        x={GHOST_BOX.x + 10}
                        y={GHOST_BOX.y + 22}
                        width={32}
                        height={16}
                        rx={4}
                      />
                      <text className="slclu-ghost__on" x={GHOST_BOX.x + 26} y={GHOST_BOX.y + 33.5} textAnchor="middle">
                        {GHOSTS[step.ghost].on}
                      </text>
                      <text className="slclu-ghost__proc" x={GHOST_BOX.x + 49} y={GHOST_BOX.y + 34}>
                        {GHOSTS[step.ghost].proc}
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
              {term.steps.map((step, index) => (
                <g key={`mark-${index}`} className={`slclu-flow__mark${stepState(index)}`} style={delay(index)}>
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
            </g>
          ) : null}
        </svg>
      </div>

      <div className="slclu-legend">
        <span>
          <i className="slclu-key slclu-key--dynamo" aria-hidden="true" /> Dynamo: operator and its Pods
        </span>
        <span>
          <i className="slclu-key slclu-key--kuberay" aria-hidden="true" /> KubeRay: operator and its Pods
        </span>
        <span>
          <i className="slclu-key slclu-key--training" aria-hidden="true" /> GPU for training
        </span>
        <span>
          <i className="slclu-key slclu-key--inference" aria-hidden="true" /> GPU for inference
        </span>
        <span>
          <i className="slclu-key slclu-key--free" aria-hidden="true" /> Free GPU
        </span>
      </div>

      <div className="slclu-panel">
        <div aria-live="polite">
          {term ? (
            <>
              <p className="slclu-panel__title">
                <span className="slclu-panel__group">{GROUPS.find((group) => group.id === term.group)?.label}</span>
                {term.label}
              </p>
              <p className="slclu-panel__text">{term.tip}</p>
              {term.more ? <p className="slclu-panel__more">{term.more}</p> : null}
            </>
          ) : (
            <>
              <p className="slclu-panel__title">Where each part runs</p>
              <p className="slclu-panel__text">
                Each named box is a Pod, and each row inside a Pod is a process, marked CPU or GPU. Hover over a term for
                a short definition, or select it to see what it covers and trace its path through the cluster.
              </p>
            </>
          )}
        </div>
        {term?.steps ? (
          <ol className="slclu-steps" onMouseLeave={() => setHoveredStep(null)}>
            {term.steps.map((step, index) => (
              <li key={index}>
                <button
                  type="button"
                  className={`slclu-step${activeStep === index ? " is-active" : ""}`}
                  aria-pressed={pinnedStep === index}
                  onMouseEnter={() => setHoveredStep(index)}
                  onFocus={() => setHoveredStep(index)}
                  onBlur={() => setHoveredStep(null)}
                  onClick={() => setPinnedStep(pinnedStep === index ? null : index)}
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
        {term ? null : (
          <button type="button" className="slclu-start" onClick={() => select("dgd")}>
            Trace a DynamoGraphDeployment
          </button>
        )}
      </div>
    </div>
  );
}

export default SlimeClusterMap;
