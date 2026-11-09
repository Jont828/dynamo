// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

package operatorchart_test

import (
	"testing"

	configv1alpha1 "github.com/ai-dynamo/dynamo/deploy/operator/api/config/v1alpha1"
	"github.com/ai-dynamo/dynamo/deploy/operator/internal/testing/operatorchart"
	"k8s.io/apimachinery/pkg/apis/meta/v1/unstructured"
	k8sruntime "k8s.io/apimachinery/pkg/runtime"
	"k8s.io/apimachinery/pkg/runtime/serializer"
)

func TestOperatorConfigKubeRaySwitch(t *testing.T) {
	tests := []struct {
		name   string
		values map[string]any
		want   bool
	}{
		{name: "values without global settings disable the integration", values: nil, want: false},
		{name: "values that predate global.kuberay disable the integration", values: map[string]any{"global": map[string]any{"grove": map[string]any{"install": false, "enabled": false}}}, want: false},
		{name: "platform defaults disable the integration", values: map[string]any{"global": map[string]any{"kuberay": map[string]any{"install": false, "enabled": false}}}, want: false},
		{name: "external KubeRay enables the integration", values: map[string]any{"global": map[string]any{"kuberay": map[string]any{"install": false, "enabled": true}}}, want: true},
		{name: "bundled KubeRay enables the integration", values: map[string]any{"global": map[string]any{"kuberay": map[string]any{"install": true, "enabled": false}}}, want: true},
		{name: "bundled and enabled KubeRay enables the integration", values: map[string]any{"global": map[string]any{"kuberay": map[string]any{"install": true, "enabled": true}}}, want: true},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			t.Log("Render the production operator configuration")
			objects, err := operatorchart.Render("templates/operator-config.yaml", operatorchart.Options{
				ReleaseName: "dynamo-platform",
				Namespace:   "dynamo-system",
				Values:      tt.values,
			})
			if err != nil {
				t.Fatalf("Render() error = %v", err)
			}
			if len(objects) != 1 {
				t.Fatalf("rendered %d objects, want 1", len(objects))
			}
			data, found, err := unstructured.NestedString(objects[0].Object, "data", "config.yaml")
			if err != nil || !found {
				t.Fatalf("config.yaml found = %v, error = %v", found, err)
			}

			t.Log("Strictly decode the configuration so a misspelled or misplaced key fails")
			scheme := k8sruntime.NewScheme()
			if err := configv1alpha1.AddToScheme(scheme); err != nil {
				t.Fatalf("AddToScheme() error = %v", err)
			}
			codecs := serializer.NewCodecFactory(scheme, serializer.EnableStrict)
			config := &configv1alpha1.OperatorConfiguration{}
			if err := k8sruntime.DecodeInto(codecs.UniversalDecoder(), []byte(data), config); err != nil {
				t.Fatalf("strict decode error = %v", err)
			}

			t.Log("Require an explicit boolean so the chart never falls back to auto-detection")
			enabled := config.Orchestrators.KubeRay.Enabled
			if enabled == nil {
				t.Fatalf("orchestrators.kubeRay.enabled is unset, want %v", tt.want)
			}
			if *enabled != tt.want {
				t.Errorf("orchestrators.kubeRay.enabled = %v, want %v", *enabled, tt.want)
			}
		})
	}
}
