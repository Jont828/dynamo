// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

package features

import (
	"context"

	"k8s.io/client-go/rest"
	"sigs.k8s.io/controller-runtime/pkg/log"
)

// KubeRay enables the KubeRay integration for Ray-based reinforcement learning trainers.
//
// Owner: @Jont828
// Experimental since: v1.8.0
// Beta since: N/A
// GA since: N/A
// Configuration: orchestrators.kubeRay.enabled
// Auto-detection: ray.io/v1 rayjobs resource
// Requires: KubeRay serving ray.io/v1 RayJob resources
// Default: true when the ray.io/v1 rayjobs resource is detected; false otherwise
//
// Unlike Grove, LWS, Kai Scheduler, and DRA, an explicit true does not stop the
// operator when the RayJob API is not served at startup: the gate stays off and
// the operator logs an error. The operator must start without KubeRay, `helm
// upgrade` never installs a subchart's CRDs, and an optional RL integration must
// not take down DGD serving.
const KubeRay Name = "kubeRay"

// resolveKubeRay resolves the KubeRay gate from the configured override: false
// disables the gate without discovery, and nil or true enables it when the
// ray.io/v1 RayJob API is served. An explicit true without the API logs an error
// and disables the gate instead of failing. Discovery errors are returned, and
// when discovery runs, a nil config retains the native discovery-unavailable
// error.
func resolveKubeRay(ctx context.Context, config *rest.Config, configured *bool) (bool, error) {
	// The chart renders an explicit false by default, so a disabled integration must not depend on discovery.
	if configured != nil && !*configured {
		return false, nil
	}

	// Discover the exact resource the integration creates before resolving the override.
	available, err := detectAPIAvailability(ctx, config, "ray.io", "v1", "rayjobs")
	if err != nil {
		return false, err
	}

	// Report an explicitly enabled but missing API without stopping the operator.
	enabled, unavailable := resolve(configured, available,
		"orchestrators.kubeRay.enabled is true, but the ray.io/v1 RayJob API was not found at startup")
	if unavailable != nil {
		log.FromContext(ctx).Error(unavailable,
			"KubeRay integration is disabled; install the KubeRay CRDs and restart the operator")
	}
	return enabled, nil
}
