<!--
SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
SPDX-License-Identifier: Apache-2.0
-->

# Dynamo Operator Helm Chart

This standalone chart installs the Dynamo Kubernetes operator. The Dynamo platform chart also
includes it as a dependency.

## External Grove prerequisite

The standalone chart does not install Grove or run the platform chart's Grove compatibility
preflight. Before installing or upgrading the operator with Grove integration enabled, ensure your
deployment gate verifies both of the following:

- The Grove controller satisfies the version required by the matching Dynamo platform chart.
- The matching Grove CRDs are installed, and the controller Deployment completed its rollout.

Upgrade the Grove controller and its CRDs together before applying the Dynamo operator chart.

## External KubeRay prerequisite

The standalone chart does not install KubeRay or run the platform chart's KubeRay compatibility
preflight, and it rejects `global.kuberay.install=true` unless `global.kuberay.enabled=true` is also
set. Before setting `global.kuberay.enabled=true`, ensure your deployment gate verifies both of the
following:

- The KubeRay controller is at or above the minimum version of the matching Dynamo platform chart,
  its `dynamo.nvidia.com/kuberay-min-version` annotation.
- The `rayclusters.ray.io` and `rayjobs.ray.io` CRDs are installed and serve `ray.io/v1`. Helm does
  not upgrade KubeRay CRDs; replace them with `kubectl replace -k` when upgrading KubeRay.

The operator detects the RayJob API only at startup. If the API is missing, the operator still
starts, leaves its KubeRay integration off, and logs an error; restart it after installing the CRDs.
