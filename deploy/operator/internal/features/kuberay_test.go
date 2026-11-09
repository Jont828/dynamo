// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

package features

import (
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strings"
	"sync/atomic"
	"testing"

	"github.com/go-logr/zapr"
	"go.uber.org/zap"
	"go.uber.org/zap/zapcore"
	"go.uber.org/zap/zaptest/observer"
	metav1 "k8s.io/apimachinery/pkg/apis/meta/v1"
	"k8s.io/client-go/rest"
	"sigs.k8s.io/controller-runtime/pkg/log"
)

func TestResolveKubeRay(t *testing.T) {
	const (
		rayPath         = "/apis/ray.io/v1"
		missingRayJob   = "orchestrators.kubeRay.enabled is true, but the ray.io/v1 RayJob API was not found at startup"
		disabledMessage = "KubeRay integration is disabled; install the KubeRay CRDs and restart the operator"
	)
	tests := []struct {
		name           string
		configured     *bool
		status         int
		resource       string
		skipsDiscovery bool
		want           bool
		wantErr        string
		wantLog        bool
	}{
		{name: "auto-detect enables a served RayJob", status: http.StatusOK, resource: "rayjobs", want: true},
		{name: "auto-detect disables an absent group version", status: http.StatusNotFound},
		{name: "auto-detect disables when only RayCluster is served", status: http.StatusOK, resource: "rayclusters"},
		{name: "auto-detect ignores a RayJob subresource alone", status: http.StatusOK, resource: "rayjobs/status"},
		{name: "explicit false disables a served RayJob without discovery", configured: new(false), status: http.StatusOK, resource: "rayjobs", skipsDiscovery: true},
		{name: "explicit false ignores a failing discovery", configured: new(false), status: http.StatusInternalServerError, skipsDiscovery: true},
		{name: "explicit true enables a served RayJob", configured: new(true), status: http.StatusOK, resource: "rayjobs", want: true},
		{name: "explicit true without the RayJob API keeps the operator running", configured: new(true), status: http.StatusNotFound, wantLog: true},
		{name: "explicit true with only RayCluster served keeps the operator running", configured: new(true), status: http.StatusOK, resource: "rayclusters", wantLog: true},
		{name: "forbidden discovery fails resolution", configured: new(true), status: http.StatusForbidden, wantErr: "discover ray.io/v1 API resources: Forbidden"},
		{name: "discovery failure fails resolution", status: http.StatusInternalServerError, wantErr: "discover ray.io/v1 API resources: Internal Server Error"},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			t.Log("Serve the exact KubeRay API discovery path")
			var requests atomic.Int32
			server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
				requests.Add(1)
				if r.URL.Path != rayPath {
					t.Errorf("unexpected discovery path %q", r.URL.Path)
					http.NotFound(w, r)
					return
				}
				w.Header().Set("Content-Type", "application/json")
				w.WriteHeader(tt.status)
				var response any = metav1.Status{Kind: "Status", APIVersion: "v1", Status: metav1.StatusFailure, Code: int32(tt.status), Message: http.StatusText(tt.status)}
				if tt.status == http.StatusOK {
					resources := []metav1.APIResource{}
					if tt.resource != "" {
						resources = append(resources, metav1.APIResource{Name: tt.resource})
					}
					response = metav1.APIResourceList{Kind: "APIResourceList", APIVersion: "v1", GroupVersion: strings.TrimPrefix(r.URL.Path, "/apis/"), APIResources: resources}
				}
				if err := json.NewEncoder(w).Encode(response); err != nil {
					t.Errorf("write discovery response: %v", err)
				}
			}))
			defer server.Close()

			t.Log("Resolve the configured override against the RayJob API")
			core, logs := observer.New(zapcore.InfoLevel)
			ctx := log.IntoContext(t.Context(), zapr.NewLogger(zap.New(core)))
			enabled, err := resolveKubeRay(ctx, &rest.Config{Host: server.URL}, tt.configured)
			if (err == nil) != (tt.wantErr == "") {
				t.Fatalf("resolveKubeRay() error = %v, want %q", err, tt.wantErr)
			}
			if err != nil && err.Error() != tt.wantErr {
				t.Errorf("resolveKubeRay() error = %q, want %q", err, tt.wantErr)
			}
			if enabled != tt.want {
				t.Errorf("resolveKubeRay() = %v, want %v", enabled, tt.want)
			}

			t.Log("Skip discovery only when the integration is explicitly disabled")
			if discovered := requests.Load() > 0; discovered == tt.skipsDiscovery {
				t.Errorf("discovered the RayJob API = %v, want %v", discovered, !tt.skipsDiscovery)
			}

			t.Log("Log an error only when an explicit true finds no RayJob API")
			errorLogs := logs.FilterLevelExact(zapcore.ErrorLevel).All()
			wantErrorLogs := 0
			if tt.wantLog {
				wantErrorLogs = 1
			}
			if len(errorLogs) != wantErrorLogs {
				t.Fatalf("logged %d errors, want %d: %v", len(errorLogs), wantErrorLogs, errorLogs)
			}
			for _, entry := range errorLogs {
				if got := entry.ContextMap()["error"]; entry.Message != disabledMessage || got != missingRayJob {
					t.Errorf("error log = %q with error %v, want %q with error %q", entry.Message, got, disabledMessage, missingRayJob)
				}
			}
		})
	}
}
