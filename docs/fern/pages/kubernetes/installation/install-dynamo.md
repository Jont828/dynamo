---
# SPDX-FileCopyrightText: Copyright (c) 2025-2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
# SPDX-License-Identifier: Apache-2.0
title: Installation Guide
subtitle: Install accelerator support and the Dynamo Platform on Kubernetes.
---

This guide walks you through installing everything needed to deploy models with Dynamo on Kubernetes. Follow the steps in order — each builds on the previous one.

## Prerequisites

Before you begin, make sure you have Helm v3 or later and choose the accelerator type in your
cluster:

<Tabs>
<Tab title="NVIDIA GPU">

- A Kubernetes 1.30 or later cluster with NVIDIA GPU nodes. See the cloud provider guides if you need to create one:
  - [Amazon EKS](managed-kubernetes/eks/eks-setup.mdx) | [Azure AKS](managed-kubernetes/azure/aks-setup.mdx) | [Google GKE](managed-kubernetes/gcp/gke-setup.mdx)
  - For local development: [Minikube Setup](../../cli/installation/minikube-setup.mdx)
- `kubectl` 1.30 or later.

> [!IMPORTANT]
> The GPU Operator in the first installation step can install NVIDIA drivers. Do not also enable
> provider-managed drivers when you create the GPU node pool. If the nodes already have drivers,
> disable GPU Operator driver management as shown in that step.

</Tab>
<Tab title="Intel GPU">

- A Kubernetes 1.34 or later cluster with Intel GPU nodes and the `resource.k8s.io/v1` Dynamic Resource Allocation (DRA) API.
- `kubectl` matching the cluster's Kubernetes minor version.
- The [Intel resource drivers for Kubernetes](https://github.com/intel/intel-resource-drivers-for-kubernetes) installed with a `DeviceClass` named `gpu.intel.com`.

> [!IMPORTANT]
> The Dynamo Platform chart does not install the Intel GPU node driver or Intel resource driver.
> Install them before Dynamo workloads request Intel GPUs.

</Tab>
</Tabs>

Verify the client tools:

```bash
kubectl version --client
helm version
```

## Overview

Every Dynamo deployment requires accelerator support and the **Dynamo Platform**. NVIDIA GPU clusters can use the NVIDIA GPU Operator. Intel GPU clusters use the Intel resource driver with DRA. The Dynamo Platform installation is the same after the cluster exposes its accelerator resources. Everything else is optional.

| Optional Component | When you need it | Required for |
|-----------|-----------------|--------------|
| Grove + KAI Scheduler | Multinode or disaggregated inference | Multinode deployments (operator errors without Grove or LWS) |
| Network Operator / RDMA | Disaggregated inference in production | Acceptable KV cache transfer performance (TCP fallback has ~200-500x degradation) |
| kube-prometheus-stack | Autoscaling, metrics dashboards, or the Planner | Planner `sla` mode, KEDA/HPA autoscaling |
| Shared storage (model cache) | Large models (>70B) or many replicas | Avoiding per-pod downloads and HuggingFace rate limits |
| KubeRay | Reinforcement learning (RL) trainers that run on Ray | KubeRay `RayJob` and `RayCluster` resources |

**Grove + KAI Scheduler** — Grove is the default multinode orchestrator. The operator returns a hard error on multinode deployments if neither Grove nor [LeaderWorkerSet (LWS)](https://github.com/kubernetes-sigs/lws#installation) is available. KAI Scheduler is optional but recommended alongside Grove for GPU-aware scheduling. See [Multinode Orchestration](multinode-orchestration.md) for details.

**Network Operator / RDMA** — Without RDMA, disaggregated inference falls back to TCP automatically, but with severe performance degradation (~98s TTFT vs ~200-500ms with RDMA). Required for any production disaggregated deployment. Setup is cloud-provider-specific — see [RDMA Setup](rdma-setup/overview.md) and your cloud provider guide.

**kube-prometheus-stack** — Required for the Planner's `sla` optimization mode (it reads live TTFT/ITL metrics from Prometheus). Also required for KEDA/HPA-based autoscaling. The Planner's `throughput` mode can function without it using internal queue depth signals, but metrics-driven features will not work. See [Metrics](../operations/observability.mdx) for details.

**Shared storage** — Prevents each pod from downloading model weights independently. Without it, large models (>70B) take hours to download per pod, and many replicas will hit HuggingFace rate limits. Not enforced by the operator — this is an operational concern. See the [Model Storage Overview](model-storage/overview.md) to choose a storage backend.

**KubeRay** — Runs Ray clusters and Ray jobs on Kubernetes. RL trainers such as Slime and verl run as KubeRay RayJobs while Dynamo serves their rollouts; see [Run RL Training on Kubernetes](../../use-cases/reinforcement-learning/kubernetes-training.mdx). The Dynamo Platform chart can install KubeRay or check an existing installation; see [KubeRay](#kuberay).

<Steps toc={true} tocDepth={2}>

<Step title="Install accelerator support">

<Tabs>
<Tab title="NVIDIA GPU">

The [NVIDIA GPU Operator](https://docs.nvidia.com/datacenter/cloud-native/gpu-operator/latest/getting-started.html) automates deployment of the drivers, container toolkit, device plugin, and monitoring components used by NVIDIA GPU nodes.

```bash
helm repo add nvidia https://helm.ngc.nvidia.com/nvidia
helm repo update

helm install gpu-operator nvidia/gpu-operator \
  --namespace gpu-operator \
  --create-namespace
  # Add a trailing \ above before uncommenting the following setting.
  # --set driver.enabled=false
```

Set `driver.enabled=false` when the nodes already have provider-managed NVIDIA drivers. See the
[AKS](managed-kubernetes/azure/aks-setup.mdx), [EKS](managed-kubernetes/eks/eks-setup.mdx), or
[GKE](managed-kubernetes/gcp/gke-setup.mdx) guide for provider-specific requirements.

Verify the installation:

```bash
kubectl get pods --namespace gpu-operator
```

</Tab>
<Tab title="Intel GPU">

Install the [Intel resource drivers for Kubernetes](https://github.com/intel/intel-resource-drivers-for-kubernetes) by following the project's installation instructions. The driver must publish a `DeviceClass` named `gpu.intel.com` and `ResourceSlice` objects for the Intel GPU nodes.

Verify the DRA API and Intel devices:

```bash
kubectl api-resources --api-group=resource.k8s.io | grep -E 'deviceclasses|resourceclaims|resourceslices'
kubectl get deviceclass gpu.intel.com
kubectl get resourceslices
```

The Dynamo Platform chart does not install these Intel components. After they are present, install
Dynamo normally in the next step. The operator automatically detects `resource.k8s.io/v1`; no
Dynamo Helm value is required to enable DRA.

For a complete deployment, see [Deploy on Intel GPUs with DRA](../model-deployment/deploy-on-intel-gpus.mdx).

</Tab>
</Tabs>

</Step>

<Step title="Install the Dynamo Platform">

Set your environment variables:

```bash
export NAMESPACE=dynamo-system
export RELEASE_VERSION=1.2.1  # match a version from https://github.com/ai-dynamo/dynamo/releases
```

```bash
helm fetch https://helm.ngc.nvidia.com/nvidia/ai-dynamo/charts/dynamo-platform-$RELEASE_VERSION.tgz
helm install dynamo-platform dynamo-platform-$RELEASE_VERSION.tgz \
  --namespace $NAMESPACE \
  --create-namespace
  # Note: add \ to --create-namespace above when uncommenting any optional flags below
  #
  # Grove + KAI Scheduler — uncomment if using multinode or disaggregated inference.
  # Option A (install=true): Dynamo installs and manages Grove/KAI as bundled subcharts (dev/testing):
  # --set "global.grove.install=true" \
  # --set "global.kai-scheduler.install=true" \
  # --set-string "kai-scheduler.scheduler.args.default-staleness-grace-period=-1s" \
  # Option B (enabled=true): Grove/KAI are already installed externally (production):
  # --set "global.grove.enabled=true" \
  # --set "global.kai-scheduler.enabled=true" \
  #
  # KubeRay — uncomment to install KubeRay or to check an existing installation (charts 1.8.0 and later).
  # Option A (install=true): Dynamo installs KubeRay as a bundled subchart (dev/testing, clusters without KubeRay):
  # --set "global.kuberay.install=true" \
  # Option B (enabled=true): KubeRay is already installed externally (production):
  # --set "global.kuberay.enabled=true" \
  #
  # kube-prometheus-stack — uncomment if Prometheus is installed (required for Planner sla mode and autoscaling):
  # --set "dynamo-operator.dynamo.metrics.prometheusEndpoint=http://prometheus-kube-prometheus-prometheus.monitoring.svc.cluster.local:9090"
```

> [!TIP]
> All `helm install` commands can be customized with your own values file: `helm install ... -f your-values.yaml`

> [!WARNING]
> **Experimental. Development clusters only.** The unfinished DGDR v1beta2 schemas are disabled by
> default. The `1.2.1` chart shown above does not support this feature gate. To test the API before
> a supporting release is available, use a development chart built from the current `main` branch
> and add
> `--set "dynamo-operator.dgdrV1Beta2.enabled=true"` to the Helm command.
> The flag adds the v1beta2 `DynamoGraphDeploymentRequest` schema and installs the
> `DynamoGraphDeploymentRun` and `DynamoGraphDeploymentCandidate` Custom Resource Definitions
> (CRDs). It does not enable v1beta2 reconciliation, so the operator does not process resources
> created with these schemas.
>
> Kubernetes persists Run and Candidate objects in etcd. Because the schemas are not finalized,
> later schema changes can make stored objects unreadable or prevent a CRD upgrade. Do not enable
> this API on production or shared clusters.

> [!TIP]
> **Shared/Multi-Tenant Clusters**: If a cluster-wide Dynamo operator is already running, do **not** install another one. Check with:
> ```bash
> kubectl get clusterrolebinding -o json | \
>   jq -r '.items[] | select(.metadata.name | contains("dynamo-operator-manager")) |
>   "Cluster-wide operator found in namespace: \(.subjects[0].namespace)"'
> ```

> [!WARNING]
> **Namespace-restricted mode** (`namespaceRestriction.enabled=true`) is only for development and
> testing. It is not supported for production. Set `dynamo-operator.upgradeCRD=false` when you
> enable this mode.

Verify the Dynamo platform is running:

```bash
# Check CRDs
kubectl get crd | grep dynamo
# Expected: dynamographdeployments, dynamocomponentdeployments, dynamographdeploymentrequests, etc.

# Check operator and platform pods
kubectl get pods -n $NAMESPACE
# Expected: dynamo-operator-* and nats-* pods all Running
```

</Step>

<Step title="Install Optional Components">

The Dynamo install command above includes commented flags for each optional component. Install the component first, then uncomment the corresponding flag before running `helm install` in Step 2. If you've already installed Dynamo, run `helm upgrade --reset-then-reuse-values` with the flag instead, as described in [Reuse Existing Values](#reuse-existing-values).

### Multinode:

Multinode deployments require an orchestrator for workloads that span multiple nodes. Gang scheduling is strongly recommended to schedule all required Pods together and avoid partial resource allocation that can leave workloads stalled. See [Multinode Orchestration](multinode-orchestration.md) for details on orchestrator selection and configuration.

DisaggregatedSet is an opt-in multinode pathway below Grove. To request it for a new DGD, install an LWS release that serves `disaggregatedset.x-k8s.io/v1` and set `nvidia.com/enable-disaggregatedset: "true"`. When Grove is available and enabled, also set `nvidia.com/enable-grove: "false"`. Dynamo persists the selected provider in `nvidia.com/workload-provider`; installing the DS API or changing the enable annotations does not change existing deployments. If the selected provider becomes unavailable, Dynamo reports `Ready=False` instead of silently switching providers. Delete and recreate the DGD to choose a different pathway.

The following sections describe how to enable gang scheduling for each supported orchestrator.

#### Grove + KAI Scheduler

There are two ways to enable Grove and KAI Scheduler, controlled by which flags you uncomment in the Dynamo install command:

- **`install=true`** — Dynamo installs and manages Grove/KAI as bundled subcharts. Simplest path; recommended for dev/testing.
- **`enabled=true`** — Tells Dynamo that Grove/KAI are already installed and externally managed. Use this when you install Grove/KAI separately (e.g., to manage their lifecycle independently or share them across namespaces). Recommended for production.

For the `enabled=true` path, install Grove and KAI Scheduler separately first. See the [Grove installation guide](https://github.com/NVIDIA/grove/blob/main/docs/installation.md) and [KAI Scheduler deployment guide](https://github.com/NVIDIA/KAI-Scheduler) for instructions.

> [!NOTE]
> **Compatibility matrix:**
>
> | dynamo-platform | kai-scheduler | Grove |
> |-----------------|---------------|-------|
> | 1.0.x           | >= v0.13.0    | >= v0.1.0-alpha.6 |
> | 1.1.x           | >= v0.13.4    | >= v0.1.0-alpha.8 |
> | 1.3.x           | >= v0.13.4    | >= v0.1.0-alpha.8, < v0.1.0-alpha.9 |
> | 1.4.x           | >= v0.13.4    | >= v0.1.0-alpha.10 |
> | 1.5.x           | >= v0.17.0    | >= v0.1.0-alpha.13 |
> | 1.6.x           | >= v0.17.0    | >= v0.1.0-alpha.15 |
>
> Upgrade Grove in lockstep with Dynamo while the Grove APIs remain unstable. Dynamo 1.3.x expects
> Grove's earlier `ClusterTopology` API and is incompatible with the newer
> `ClusterTopologyBinding` API. Dynamo 1.4.x expects `ClusterTopologyBinding`.

#### LWS + Volcano

If you are not using Grove for multinode, you can use [LeaderWorkerSet (LWS)](https://lws.sigs.k8s.io/docs/installation/) (>= v0.7.0) with [Volcano](https://github.com/volcano-sh/volcano#quick-start-guide) for gang scheduling. Both must be installed before deploying multinode workloads.

1. Install Volcano:

```bash
helm repo add volcano-sh https://volcano-sh.github.io/helm-charts
helm repo update
helm install volcano volcano-sh/volcano -n volcano-system --create-namespace
```

2. Install LWS with Volcano gang scheduling enabled. Use an LWS release that serves `disaggregatedset.x-k8s.io/v1` (the current Dynamo operator dependency is LWS `v0.10.0`) when enabling DS; the standard DCD pathway supports LWS `v0.7.0` or newer:

```bash
export LWS_VERSION=0.10.0
helm install lws oci://registry.k8s.io/lws/charts/lws \
  --version=$LWS_VERSION \
  --namespace lws-system \
  --create-namespace \
  --set gangSchedulingManagement.schedulerProvider=volcano \
  --wait --timeout 300s
```

See the [LWS docs](https://lws.sigs.k8s.io/docs/) and [Volcano docs](https://github.com/volcano-sh/volcano#quick-start-guide) for configuration options. See [Multinode Orchestration](multinode-orchestration.md) to compare the supported orchestrators.

### Network Operator / RDMA

RDMA setup is cloud-provider-specific. See [RDMA Setup](rdma-setup/overview.md) for requirements and platform-specific instructions:

- [AKS — InfiniBand + Network Operator](rdma-setup/infiniband-on-azure.mdx)
- [EKS — EFA device plugin](managed-kubernetes/eks/eks-setup.mdx) (also see [EFA on AWS](rdma-setup/efa-on-aws.mdx))
- [GKE — GPUDirect-TCPXO](managed-kubernetes/gcp/gke-setup.mdx)

### kube-prometheus-stack

Install Prometheus before running the Dynamo install command so you can set the endpoint in one pass:

```bash
helm repo add prometheus-community https://prometheus-community.github.io/helm-charts
helm repo update

helm install prometheus prometheus-community/kube-prometheus-stack \
  --namespace monitoring --create-namespace \
  --set prometheus.prometheusSpec.podMonitorSelectorNilUsesHelmValues=false \
  --set-json 'prometheus.prometheusSpec.podMonitorNamespaceSelector={}' \
  --set-json 'prometheus.prometheusSpec.probeNamespaceSelector={}'
```

Then uncomment the `prometheusEndpoint` line in the Dynamo install command. The Dynamo operator automatically creates PodMonitors for its components. See [Metrics](../operations/observability.mdx) for dashboard setup and available metrics, and [Logging](../../reference/observability/logging.mdx) for the Grafana Loki + Alloy logging stack.

### Shared Storage for Model Caching

Set up a `ReadWriteMany` PVC so all pods share downloaded model weights instead of each downloading independently. No Dynamo chart flags are needed — storage is configured in your deployment spec. Setup is cloud-provider-specific:

- [AKS — Azure Files / Managed Lustre](model-storage/aks-storage.md)
- [EKS — EFS](model-storage/efs.mdx)
- GKE — Cloud Filestore (see [GKE guide](managed-kubernetes/gcp/gke-setup.mdx))

For large clusters with frequent model updates, consider [ModelExpress](model-storage/overview.md) for P2P model distribution and ModelStreamer for direct streaming from object storage. See [Model Caching](model-storage/overview.md) for the full walkthrough including the download Job, mount configuration, and ModelExpress setup.

### KubeRay

**Available since Dynamo v1.8.0.** KubeRay runs Ray clusters and Ray jobs on Kubernetes. Install it to run Ray-based RL trainers, such as the Slime and verl examples in [Run RL Training on Kubernetes](../../use-cases/reinforcement-learning/kubernetes-training.mdx). Those examples need only a running KubeRay operator, so with an earlier Dynamo release, install KubeRay separately. The `global.kuberay` flags also set the Dynamo operator's experimental `kubeRay` feature gate (`orchestrators.kubeRay.enabled`), which no Dynamo feature uses yet.

Run one KubeRay operator in a cluster. The preflight below expects exactly one KubeRay controller unless you select one with `dynamo-operator.kuberayPreflight.namespace` and `dynamo-operator.kuberayPreflight.deploymentName`. Check for an existing installation before you choose a flag:

```bash
kubectl get crd rayjobs.ray.io rayclusters.ray.io
kubectl get deployments --all-namespaces | grep kuberay
```

There are two ways to enable KubeRay, controlled by which flag you uncomment in the Dynamo install command:

- **`install=true`** — Dynamo installs the KubeRay operator and its CRDs as a bundled subchart. Use it for development and testing, and only on clusters without KubeRay. The bundled operator watches all namespaces and creates cluster-scoped resources with fixed names, such as the `kuberay-operator` ClusterRole. Next to an existing KubeRay, the installation fails on those names, or two operators reconcile the same Ray resources.
- **`enabled=true`** — KubeRay is already installed and managed separately, for example by following the [KubeRay operator installation guide](https://docs.ray.io/en/latest/cluster/kubernetes/getting-started/kuberay-operator-installation.html). A separately managed KubeRay is the recommended setup for production. Before each install and upgrade, a read-only preflight Job checks that exactly one KubeRay controller runs a KubeRay release of 1.7.0 or later, that its rollout is complete, and that the `rayjobs.ray.io` and `rayclusters.ray.io` CRDs serve `ray.io/v1`. The preflight does not check which namespaces the controller watches; it must watch the namespaces where you create RayJobs.

> [!IMPORTANT]
> Helm creates the bundled KubeRay CRDs only when it first installs a release, and never upgrades them. Before you add `global.kuberay.install=true` to an existing release, create the CRDs of the KubeRay version that the chart bundles. The chart's `dynamo.nvidia.com/kuberay-version` annotation names that version; replace `1.7.1` in the second command if it differs:
>
> ```bash
> helm show chart dynamo-platform-$RELEASE_VERSION.tgz | grep kuberay-version
> kubectl create -k "github.com/ray-project/kuberay/ray-operator/config/crd?ref=v1.7.1"
> ```
>
> Live upgrades reject missing CRDs or a CRD that does not serve `ray.io/v1` before recording a new
> Helm revision. Create or replace the CRDs as directed by the error, then retry. Use `kubectl create`
> rather than `kubectl apply`, because the RayJob CRD is too large for client-side apply. If an older
> chart already started the Dynamo operator without the CRDs, create them and restart the operator
> so that it detects the RayJob API.

When a live upgrade switches directly from bundled to external KubeRay, the chart checks the
external controller during rendering instead of running the KubeRay preflight Job. A rejected
transition leaves the Helm history and stored manifest unchanged. The Helm caller needs access to
read the Ray CRDs and discover the relevant Deployments. Client-only rendering skips these live
checks; use `helm upgrade --dry-run=server` to exercise them. See
[KubeRay Configuration](https://github.com/ai-dynamo/dynamo/blob/main/deploy/helm/charts/platform/README.md#kuberay-configuration)
for the permission scope, migration sequence, and recovery of an already-failed release.

Verify KubeRay:

```bash
kubectl get crd rayjobs.ray.io rayclusters.ray.io
kubectl get deployments --all-namespaces --field-selector metadata.name=kuberay-operator
# Expected: both CRDs and one kuberay-operator Deployment with all replicas available
```

For the preflight settings, upgrades of the bundled KubeRay, KAI Scheduler queues, and Argo CD, see [KubeRay Configuration](https://github.com/ai-dynamo/dynamo/blob/main/deploy/helm/charts/platform/README.md#kuberay-configuration) in the chart README.

</Step>

<Step title="Pre-Deployment Check">

Run the pre-deployment check script to validate your cluster is ready for deployments:

```bash
./deploy/pre-deployment/pre-deployment-check.sh
```

This checks kubectl connectivity, default StorageClass configuration, GPU node availability, and GPU Operator status. See [Pre-Deployment Checks](https://github.com/ai-dynamo/dynamo/tree/main/deploy/pre-deployment/README.md) for details.

</Step>

</Steps>

## Upgrade Dynamo

Dynamo supports Helm upgrades and downgrades within the installed minor release and between
adjacent minor releases. Upgrade from `N.M` to `N.(M+1)` or downgrade from `N.(M+1)` to `N.M`.
Move through every intermediate minor release for larger changes. For example, upgrade `1.2.x`
to `1.3.x`, then `1.3.x` to `1.4.x`; a direct transition from `1.2.x` to `1.4.x` is unsupported.

> [!IMPORTANT]
> Flux users need helm-controller v1.7.0 or later, first included in Flux v2.10.0. Earlier
> helm-controller versions panic on this chart's `helm.sh/hook-output-log-policy` annotation.
> If a preflight fails, inspect the retained Job Pod logs as shown in
> [Troubleshooting](#troubleshooting); Flux does not forward hook output to controller logs or events.

1. Check the installed release and operator versions:

   ```bash
   helm list --namespace $NAMESPACE
   kubectl get deployments --namespace $NAMESPACE \
     -l app.kubernetes.io/name=dynamo-operator \
     -L app.kubernetes.io/version
   ```

2. Read the [chart upgrade notes](https://github.com/ai-dynamo/dynamo/blob/main/deploy/helm/charts/platform/README.md#upgrading)
   for every minor release you cross, including the Grove and KAI Scheduler requirements.

3. Set `RELEASE_VERSION` to the next target release, download its chart, and upgrade with your
   existing configuration in `your-values.yaml`. Include all settings from the current installation,
   including any originally passed with `--set`. To reuse the installed values instead, see
   [Reuse Existing Values](#reuse-existing-values). For example, from `1.6.x` to `1.7.0`:

   ```bash
   export RELEASE_VERSION=1.7.0
   helm fetch https://helm.ngc.nvidia.com/nvidia/ai-dynamo/charts/dynamo-platform-$RELEASE_VERSION.tgz
   helm upgrade dynamo-platform dynamo-platform-$RELEASE_VERSION.tgz \
     --namespace $NAMESPACE \
     -f your-values.yaml
   ```

   Wait for the operator rollout before repeating this step for the next minor:

   ```bash
   kubectl rollout status deployment --namespace $NAMESPACE \
     -l app.kubernetes.io/name=dynamo-operator --timeout=120s
   ```

The upgrade-path check is enforced by target charts v1.7.0 and later when
`dynamo-operator.enabled=true`. Upgrades or downgrades **to** earlier charts are not checked.
The read-only `pre-install,pre-upgrade` Job runs before the operator Deployment changes; an initial
installation passes when no Deployment exists. Helm and Flux run the hook directly; Argo CD maps it
to PreSync. Raw `kubectl apply`, Argo CD selective sync, or disabled hooks do not enforce the check.
A separately managed operator release owns its upgrade policy when the subchart is disabled.
See the [chart configuration](https://github.com/ai-dynamo/dynamo/blob/main/deploy/helm/charts/platform/README.md#upgrading)
for `upgradePreflight.job` settings, including images for internal registries and per-check overrides.

### Reuse Existing Values

To change the settings of an installed release without passing all of its values again, run
`helm upgrade` with `--reset-then-reuse-values` (Helm 3.14 or later). Helm starts from the target
chart's defaults, applies the values you set on the installed release, then applies your new `--set`
and `-f` values. For example, to set the Prometheus endpoint:

```bash
helm upgrade dynamo-platform dynamo-platform-$RELEASE_VERSION.tgz \
  --namespace $NAMESPACE \
  --reset-then-reuse-values \
  --set "dynamo-operator.dynamo.metrics.prometheusEndpoint=http://prometheus-kube-prometheus-prometheus.monitoring.svc.cluster.local:9090"
```

Avoid `--reuse-values`. It replaces the target chart's defaults with those of the installed release,
so values that the target chart adds stay unset, and Helm ignores `--reset-then-reuse-values` when
you pass both. From Dynamo 1.8.0, the chart rejects a `--reuse-values` upgrade from a release that
predates the `global.kuberay` values, because Helm would otherwise install the bundled KubeRay. If
you must use `--reuse-values`, for example with Helm earlier than 3.14, also set both KubeRay flags:

```bash
helm upgrade dynamo-platform dynamo-platform-$RELEASE_VERSION.tgz \
  --namespace $NAMESPACE \
  --reuse-values \
  --set global.kuberay.install=false \
  --set global.kuberay.enabled=false
```

### Unsupported Transitions

If you have separately validated an unsupported forward upgrade, set
`unsupportedUpgradeOverride` to the target minor version. For example, to upgrade from `1.7.x` to
`1.9.x`, set `RELEASE_VERSION` to the intended `1.9.x` release and download that chart as above, then run:

```bash
helm upgrade dynamo-platform dynamo-platform-$RELEASE_VERSION.tgz \
  --namespace $NAMESPACE \
  -f your-values.yaml \
  --set-string dynamo-operator.upgradePreflight.checks.upgradePath.unsupportedUpgradeOverride=1.9
```

For an unsupported downgrade from `1.9.x` to `1.7.x`, set `RELEASE_VERSION` to the intended `1.7.x`
release and download that chart as above. Authorize the lower target minor with the downgrade override:

```bash
helm upgrade dynamo-platform dynamo-platform-$RELEASE_VERSION.tgz \
  --namespace $NAMESPACE \
  -f your-values.yaml \
  --set-string dynamo-operator.upgradePreflight.checks.upgradePath.unsupportedDowngradeOverride=1.7
```

The override must match the target operator's `N.M` version. If you leave the override in your
values, it has no effect on later upgrades or downgrades to a different minor. It applies only to
the upgrade-path check; other preflight checks still run. It permits the Helm operation but does
not make that upgrade or downgrade path supported.

## Alternative: Install with AICR

[NVIDIA AI Cluster Runtime (AICR)](https://github.com/NVIDIA/aicr) generates a version-locked recipe for the whole GPU and Dynamo stack, then deploys and validates it. Choose AICR when your cluster matches a validated Dynamo recipe and you want one reproducible install. Use the manual steps above for any other cluster. For the full walkthrough, see [Install with AICR](install-with-aicr.md).

## Next Steps

Your cluster is ready. Follow the **[Model Deployment guide](../model-deployment/introduction.mdx)** to choose between applying a tuned DGD recipe, creating a DGD directly, or using DGDR to generate one.

## Troubleshooting

**"Dynamo upgrade-path preflight failed: Unsupported Dynamo upgrade" (or downgrade)**

Cause: The target chart rejected a skipped-minor or major-version upgrade or downgrade.
For example:

```text
Dynamo upgrade-path preflight failed: Unsupported Dynamo upgrade from 1.5.0 to 1.7.0. ...
```

Find the retained Job and inspect its logs, replacing `<job-name>` with the name from the first command:

```bash
kubectl get jobs -n $NAMESPACE | grep check-upgrade-path
kubectl logs job/<job-name> -n $NAMESPACE
```

Move through every intermediate minor release. If you have validated the unsupported path,
use the target-minor override under [Unsupported Transitions](#unsupported-transitions).

**"Installed operator Deployment has no app.kubernetes.io/version label"**

Cause: The check cannot determine the installed operator version. Target-minor overrides cannot
bypass this error.

Inspect the installed release and the Deployment's metadata and image:

```bash
helm list --namespace $NAMESPACE
kubectl get deployments --namespace $NAMESPACE \
  -l app.kubernetes.io/name=dynamo-operator -o yaml
```

Confirm the version of the running operator from its image and release records. Restore the
Deployment's `metadata.labels.app.kubernetes.io/version` to that verified version in the Helm or
GitOps configuration that manages it, then retry. Do not use the target version as the installed
version; custom image tags or digests require checking the corresponding build records.

**"KubeRay preflight failed"**

Cause: With `global.kuberay.enabled=true` and `global.kuberay.install=false`, the preflight found no
compatible external KubeRay. For example, it found no KubeRay controller or more than one, an image
tag below the minimum version or one it cannot verify, a CRD that is missing or does not serve
`ray.io/v1`, or an incomplete rollout.

For a render-time rejection, use the error printed by Helm; no Job or release revision is created.
For a Job failure, inspect the retained Job's logs, replacing `<job-name>` with the name from the
first command:

```bash
kubectl get jobs -n $NAMESPACE | grep check-kuberay-compatibility
kubectl logs job/<job-name> -n $NAMESPACE
```

The message names the fix, such as the `kubectl create -k` command for missing CRDs. To select one
of several controllers, set `dynamo-operator.kuberayPreflight.namespace` and
`dynamo-operator.kuberayPreflight.deploymentName`. See
[KubeRay Configuration](https://github.com/ai-dynamo/dynamo/blob/main/deploy/helm/charts/platform/README.md#kuberay-configuration).

**"CONFIGURATION ERROR: the bundled KubeRay subchart is enabled, but global.kuberay.install is not true"**

Cause: A `helm upgrade --reuse-values` from a release whose values predate the `global.kuberay`
settings. Use `--reset-then-reuse-values` instead, or set both KubeRay flags, as described in
[Reuse Existing Values](#reuse-existing-values).

**"VALIDATION ERROR: Cannot install cluster-wide Dynamo operator"**

```
VALIDATION ERROR: Cannot install cluster-wide Dynamo operator.
Found existing namespace-restricted Dynamo operators in namespaces: ...
```

Cause: Attempting cluster-wide install on a shared cluster with existing namespace-restricted operators.

Solution: Remove the development/test namespace-restricted operators, then install one cluster-wide
operator for production use.

**CRDs already exist**

Cause: Installing CRDs on a cluster where they're already present (common on shared clusters).

Solution: The cluster-wide operator's `crd-apply` init container manages CRDs automatically. If you
encounter conflicts, check existing CRDs with `kubectl get crd | grep dynamo`.

**Pods not starting?**
```bash
kubectl describe pod <pod-name> -n $NAMESPACE
kubectl logs <pod-name> -n $NAMESPACE
```

**Bitnami etcd "unrecognized" image?**

```bash
ERROR: Original containers have been substituted for unrecognized ones.
```

Add to the helm install command:
```bash
--set "etcd.image.repository=bitnamilegacy/etcd" --set "etcd.global.security.allowInsecureImages=true"
```

**Clean uninstall?**

Before uninstalling, record any customized hook names with `helm get hooks dynamo-platform -n $NAMESPACE`.
For the default release and operator names shown in this guide, remove the retained upgrade-path
and KubeRay preflight hook resources after uninstalling:

```bash
# Uninstall the platform
helm uninstall dynamo-platform --namespace $NAMESPACE

# Remove upgrade-path hook resources that Helm does not uninstall
kubectl delete job,serviceaccount,role,rolebinding dynamo-platform-dynamo-operator-check-upgrade-path \
  --namespace $NAMESPACE --ignore-not-found

# Remove KubeRay preflight hook resources (releases with global.kuberay.enabled=true)
kubectl delete job,serviceaccount dynamo-platform-dynamo-operator-check-kuberay-compatibility \
  --namespace $NAMESPACE --ignore-not-found
kubectl get clusterrole,clusterrolebinding -o name | grep check-kuberay-compatib | xargs -r kubectl delete

# List Dynamo CRDs
kubectl get crd | grep "dynamo.*nvidia.com"

# Delete each CRD
kubectl delete crd <crd-name>
```

Helm also keeps the CRDs of a bundled KubeRay (`global.kuberay.install=true`), such as
`rayjobs.ray.io` and `rayclusters.ray.io`. Delete them only if no other workload uses KubeRay,
because deleting a CRD deletes all of its resources.

## Reference

- [Helm Chart Configuration](https://github.com/ai-dynamo/dynamo/tree/main/deploy/helm/charts/platform/README.md)
- [Deploy with DGD](../model-deployment/deploy-with-dgd.md)
- [Kubernetes API Reference](../../reference/kubernetes-api/full-api-reference.mdx)
- [ModelExpress Server](https://github.com/ai-dynamo/modelexpress)
