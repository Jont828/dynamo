/*
 * SPDX-FileCopyrightText: Copyright (c) 2025-2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
 * SPDX-License-Identifier: Apache-2.0
 *
 * Styles for SlimeClusterMap. SlimeClusterMap renders this itself, so a page
 * only renders <SlimeClusterMap />.
 *
 * Named *Styles.tsx deliberately: check_style_components.py guards CSS
 * template literals by that filename, so a stray backtick or interpolation
 * here fails the hook instead of the docs build.
 *
 * The palette matches SlimeIntegrationMapStyles: NVIDIA green for Dynamo and
 * inference, amber for training, and violet for Ray and KubeRay. Kubernetes
 * terms add blue, so the three groups of terms stay apart. The selected term's
 * group sets --slclu-lens on the root, and the path arrows, step numbers, and
 * highlights take that color. Fern sets the dark theme as a .dark class on the
 * root element.
 */
const SLIME_CLUSTER_MAP_CSS = `
.slclu {
  --slclu-text: #1a1a1a;
  --slclu-muted: #5a6572;
  --slclu-faint: #9ca3af;
  --slclu-rule: rgba(0, 0, 0, 0.12);
  --slclu-surface: #ffffff;
  --slclu-panel: #fafafa;
  --slclu-dot: rgba(0, 0, 0, 0.1);
  --slclu-wire: #b8bfc8;
  --slclu-green: #76b900;
  --slclu-green-ink: #3f6600;
  --slclu-green-tint: #f4f9e8;
  --slclu-amber: #d97706;
  --slclu-amber-ink: #92400e;
  --slclu-amber-tint: #fef5e7;
  --slclu-violet: #7c3aed;
  --slclu-violet-ink: #5b21b6;
  --slclu-violet-tint: #f5f3ff;
  --slclu-blue: #2563eb;
  --slclu-blue-ink: #1d4ed8;
  --slclu-blue-tint: #eff4ff;
  --slclu-tip-bg: #1f2328;
  --slclu-tip-text: #f3f4f6;
  --slclu-lens: var(--slclu-blue);
  --slclu-lens-ink: var(--slclu-blue-ink);
  --slclu-lens-tint: var(--slclu-blue-tint);
  --slclu-lens-on: #ffffff;
  position: relative;
  container-type: inline-size;
  margin: 1.5rem 0 2rem;
  color: var(--slclu-text);
  font-size: 15px;
  line-height: 1.55;
}

.dark .slclu {
  --slclu-text: #eeeeee;
  --slclu-muted: #a3a9b1;
  --slclu-faint: #6b7280;
  --slclu-rule: rgba(255, 255, 255, 0.14);
  --slclu-surface: #141414;
  --slclu-panel: #0a0a0a;
  --slclu-dot: rgba(255, 255, 255, 0.09);
  --slclu-wire: #4b5159;
  --slclu-green-ink: #a6dc4f;
  --slclu-green-tint: #121a07;
  --slclu-amber: #f59e0b;
  --slclu-amber-ink: #fbbf24;
  --slclu-amber-tint: #1f1405;
  --slclu-violet: #a78bfa;
  --slclu-violet-ink: #c4b5fd;
  --slclu-violet-tint: #17122b;
  --slclu-blue: #60a5fa;
  --slclu-blue-ink: #93c5fd;
  --slclu-blue-tint: #0b1526;
  --slclu-tip-bg: #2a2f36;
  --slclu-lens-on: #000000;
}

.slclu *,
.slclu *::before,
.slclu *::after {
  box-sizing: border-box;
}

.slclu--dynamo {
  --slclu-lens: var(--slclu-green);
  --slclu-lens-ink: var(--slclu-green-ink);
  --slclu-lens-tint: var(--slclu-green-tint);
  --slclu-lens-on: #000000;
}

.slclu--ray {
  --slclu-lens: var(--slclu-violet);
  --slclu-lens-ink: var(--slclu-violet-ink);
  --slclu-lens-tint: var(--slclu-violet-tint);
}

/* ---- Term buttons and their tooltip ---- */

.slclu-terms {
  display: flex;
  flex-wrap: wrap;
  gap: 8px 18px;
  margin: 0 0 12px;
}

.slclu-terms__group {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
}

.slclu-terms__group--kubernetes {
  --slclu-group: var(--slclu-blue);
  --slclu-group-ink: var(--slclu-blue-ink);
  --slclu-group-tint: var(--slclu-blue-tint);
}

.slclu-terms__group--dynamo {
  --slclu-group: var(--slclu-green);
  --slclu-group-ink: var(--slclu-green-ink);
  --slclu-group-tint: var(--slclu-green-tint);
}

.slclu-terms__group--ray {
  --slclu-group: var(--slclu-violet);
  --slclu-group-ink: var(--slclu-violet-ink);
  --slclu-group-tint: var(--slclu-violet-tint);
}

.slclu-terms__label {
  margin-right: 2px;
  color: var(--slclu-group-ink);
  font-size: 11px;
  font-weight: 700;
  letter-spacing: 0.08em;
  text-transform: uppercase;
}

.slclu-term {
  margin: 0;
  padding: 4px 11px;
  border: 1px solid var(--slclu-rule);
  border-radius: 999px;
  background: var(--slclu-surface);
  color: var(--slclu-text);
  font: inherit;
  font-size: 13px;
  font-weight: 600;
  line-height: 1.3;
  cursor: pointer;
  transition: border-color 0.2s ease, background-color 0.2s ease, color 0.2s ease;
}

.slclu-term:hover {
  border-color: var(--slclu-group);
}

.slclu-term[aria-pressed="true"] {
  border-color: var(--slclu-group);
  background: var(--slclu-group-tint);
  color: var(--slclu-group-ink);
  box-shadow: inset 0 0 0 1px var(--slclu-group);
}

.slclu-term:focus-visible {
  outline: 2px solid var(--slclu-group);
  outline-offset: 2px;
}

.slclu-tip {
  position: absolute;
  z-index: 30;
  padding: 10px 12px;
  border-radius: 10px;
  background: var(--slclu-tip-bg);
  color: var(--slclu-tip-text);
  font-size: 13px;
  font-weight: 400;
  line-height: 1.5;
  box-shadow: 0 10px 28px rgba(0, 0, 0, 0.22);
  pointer-events: none;
  animation: slclu-tip-in 0.15s ease-out both;
}

.dark .slclu-tip {
  box-shadow: 0 10px 28px rgba(0, 0, 0, 0.5), 0 0 0 1px rgba(255, 255, 255, 0.08);
}

.slclu-tip::before {
  content: "";
  position: absolute;
  top: -5px;
  left: calc(var(--slclu-caret) - 5px);
  width: 10px;
  height: 10px;
  background: var(--slclu-tip-bg);
  transform: rotate(45deg);
}

.slclu-tip__term {
  display: block;
  margin-bottom: 2px;
  font-weight: 700;
}

.slclu-tip--kubernetes .slclu-tip__term {
  color: #93c5fd;
}

.slclu-tip--dynamo .slclu-tip__term {
  color: #a6dc4f;
}

.slclu-tip--ray .slclu-tip__term {
  color: #c4b5fd;
}

/* ---- Diagram ---- */

.slclu-stage {
  border: 1px solid var(--slclu-rule);
  border-radius: 12px;
  background-color: var(--slclu-panel);
  background-image: radial-gradient(var(--slclu-dot) 0.9px, transparent 0.9px);
  background-size: 14px 14px;
  overflow-x: auto;
}

.slclu-svg {
  display: block;
  width: 100%;
  min-width: 640px;
  height: auto;
  font-family: inherit;
}

.slclu-you rect {
  fill: var(--slclu-surface);
  stroke: var(--slclu-faint);
  stroke-width: 1.25;
  transition: stroke 0.2s ease, fill 0.2s ease;
}

.slclu-you text {
  fill: var(--slclu-muted);
  font-family: RobotoMono, ui-monospace, monospace;
  font-size: 11px;
  font-weight: 700;
}

.slclu-you.is-lit rect {
  fill: var(--slclu-lens-tint);
  stroke: var(--slclu-lens);
  stroke-width: 1.75;
}

.slclu-you.is-lit text {
  fill: var(--slclu-lens-ink);
}

.slclu-entry path,
.slclu-mounts path {
  fill: none;
  stroke: var(--slclu-wire);
  stroke-width: 1.5;
  stroke-dasharray: 4 3;
}

.slclu-entry polygon,
.slclu-mounts polygon {
  fill: var(--slclu-wire);
}

.slclu-mounts text {
  fill: var(--slclu-muted);
  font-family: RobotoMono, ui-monospace, monospace;
  font-size: 10.5px;
  font-weight: 700;
}

.slclu-frame {
  fill: var(--slclu-surface);
  fill-opacity: 0.55;
  stroke: var(--slclu-faint);
  stroke-width: 1.5;
  transition: stroke 0.2s ease, stroke-width 0.2s ease;
}

.slclu-zone-label {
  fill: var(--slclu-muted);
  font-size: 10.5px;
  font-weight: 700;
  letter-spacing: 0.12em;
}

.slclu-note {
  fill: var(--slclu-muted);
  font-size: 11px;
  font-style: italic;
}

.slclu-box__bg {
  fill: var(--slclu-surface);
  stroke: var(--slclu-rule);
  stroke-width: 1.25;
  transition: stroke 0.2s ease, stroke-width 0.2s ease, fill 0.2s ease;
}

.slclu-box--control .slclu-box__bg {
  fill: var(--slclu-panel);
  stroke-dasharray: 5 4;
  stroke: var(--slclu-faint);
}

.slclu-box--volume .slclu-box__bg {
  fill: var(--slclu-surface);
  stroke: var(--slclu-faint);
  stroke-dasharray: 5 4;
}

.slclu-sub {
  fill: var(--slclu-surface);
  stroke: var(--slclu-rule);
  stroke-width: 1;
}

.slclu-sub__text {
  fill: var(--slclu-muted);
  font-size: 12px;
}

.slclu-box__title {
  fill: var(--slclu-text);
  font-size: 13.5px;
  font-weight: 700;
}

.slclu-frame.is-lit,
.slclu-box.is-lit .slclu-box__bg {
  stroke: var(--slclu-lens);
  stroke-width: 2.75;
  stroke-dasharray: none;
}

.slclu-box.is-lit .slclu-box__bg {
  fill: var(--slclu-lens-tint);
}

.slclu-object rect {
  fill: var(--slclu-surface);
  stroke: var(--slclu-faint);
  stroke-width: 1;
  transition: fill 0.2s ease, stroke 0.2s ease, opacity 0.2s ease;
}

.slclu-object text {
  fill: var(--slclu-muted);
  font-family: RobotoMono, ui-monospace, monospace;
  font-size: 10.5px;
  font-weight: 700;
}

.slclu-object.is-lit rect {
  fill: var(--slclu-lens-tint);
  stroke: var(--slclu-lens);
  stroke-width: 1.75;
}

.slclu-object.is-lit text {
  fill: var(--slclu-lens-ink);
}

.slclu-object.is-dim {
  opacity: 0.35;
}

.slclu-gpu {
  stroke-width: 1.25;
}

.slclu-gpu--training {
  fill: var(--slclu-amber);
  stroke: var(--slclu-amber);
}

.slclu-gpu--inference {
  fill: var(--slclu-green);
  stroke: var(--slclu-green);
}

.slclu-gpu--free {
  fill: var(--slclu-surface);
  stroke: var(--slclu-faint);
}

.slclu-file rect {
  fill: var(--slclu-panel);
  stroke: var(--slclu-rule);
  stroke-width: 1;
}

.slclu-file text {
  fill: var(--slclu-muted);
  font-family: RobotoMono, ui-monospace, monospace;
  font-size: 10.5px;
}

.slclu-pod {
  transition: opacity 0.2s ease;
}

.slclu-pod--dynamo {
  --slclu-owner: var(--slclu-green);
  --slclu-owner-tint: var(--slclu-green-tint);
}

.slclu-pod--kuberay {
  --slclu-owner: var(--slclu-violet);
  --slclu-owner-tint: var(--slclu-violet-tint);
}

.slclu-pod__box {
  fill: var(--slclu-surface);
  stroke: var(--slclu-owner);
  stroke-width: 1.75;
  transition: stroke 0.2s ease, stroke-width 0.2s ease;
}

.slclu-pod__halo {
  fill: none;
  stroke: var(--slclu-lens);
  stroke-width: 9;
  opacity: 0;
  transition: opacity 0.2s ease;
}

.slclu-pod.is-lit .slclu-pod__box {
  stroke: var(--slclu-lens);
  stroke-width: 2.5;
}

.slclu-pod.is-lit .slclu-pod__halo {
  opacity: 0.22;
}

.slclu-pod.is-dim {
  opacity: 0.3;
}

.slclu-pod__name {
  fill: var(--slclu-muted);
  font-family: RobotoMono, ui-monospace, monospace;
  font-size: 10px;
  font-weight: 700;
}

.slclu-proc__lit {
  fill: var(--slclu-lens-tint);
  stroke: var(--slclu-lens);
  stroke-width: 1.25;
  opacity: 0;
  transition: opacity 0.2s ease;
}

.slclu-proc.is-lit .slclu-proc__lit {
  opacity: 1;
}

.slclu-proc__name {
  fill: var(--slclu-text);
  font-size: 12px;
  font-weight: 600;
}

.slclu-chip rect {
  fill: var(--slclu-panel);
  stroke: var(--slclu-faint);
  stroke-width: 1;
}

.slclu-chip text {
  fill: var(--slclu-muted);
  font-family: RobotoMono, ui-monospace, monospace;
  font-size: 9.5px;
  font-weight: 700;
  letter-spacing: 0.04em;
}

.slclu-chip--training rect {
  fill: var(--slclu-amber);
  stroke: var(--slclu-amber);
}

.slclu-chip--inference rect {
  fill: var(--slclu-green);
  stroke: var(--slclu-green);
}

.slclu-chip--training text,
.slclu-chip--inference text {
  fill: #000000;
}

/* ---- A selected term's path ---- */

.slclu-flow__step,
.slclu-flow__mark {
  transition: opacity 0.2s ease;
}

.slclu-flow__step.is-faded,
.slclu-flow__mark.is-faded {
  opacity: 0.14;
}

.slclu-arrow path {
  fill: none;
  stroke: var(--slclu-lens);
  stroke-width: 2.25;
  stroke-linejoin: round;
  stroke-dasharray: 1 2;
  stroke-dashoffset: 1;
  animation: slclu-draw 0.45s ease-out var(--slclu-delay, 0s) forwards;
  transition: stroke-width 0.2s ease;
}

.slclu-arrow polygon {
  fill: var(--slclu-lens);
  animation: slclu-fade 0.2s ease-out calc(var(--slclu-delay, 0s) + 0.35s) both;
}

.slclu-arrow--dashed path {
  stroke-dasharray: 5 4;
  stroke-dashoffset: 0;
  animation: slclu-fade 0.35s ease-out var(--slclu-delay, 0s) both;
}

.slclu-flow__step.is-active .slclu-arrow path {
  stroke-width: 3;
}

.slclu-flow__mark > * {
  animation: slclu-fade 0.3s ease-out calc(var(--slclu-delay, 0s) + 0.15s) both;
}

.slclu-flow__label {
  fill: var(--slclu-lens-ink);
  font-family: RobotoMono, ui-monospace, monospace;
  font-size: 11px;
  font-weight: 700;
  paint-order: stroke;
  stroke: var(--slclu-surface);
  stroke-width: 4px;
  stroke-linejoin: round;
}

.slclu-badge circle {
  fill: var(--slclu-lens);
  stroke: var(--slclu-surface);
  stroke-width: 2;
}

.slclu-badge text {
  fill: var(--slclu-lens-on);
  font-size: 10.5px;
  font-weight: 700;
}

.slclu-ghost {
  animation: slclu-fade 0.35s ease-out var(--slclu-delay, 0s) both;
}

.slclu-ghost__box {
  fill: var(--slclu-lens-tint);
  stroke: var(--slclu-lens);
  stroke-width: 1.5;
  stroke-dasharray: 5 4;
}

.slclu-ghost__chip {
  fill: none;
  stroke: var(--slclu-lens);
  stroke-width: 1;
  stroke-dasharray: 3 2;
}

.slclu-ghost__name,
.slclu-ghost__on {
  fill: var(--slclu-lens-ink);
  font-family: RobotoMono, ui-monospace, monospace;
  font-weight: 700;
}

.slclu-ghost__name {
  font-size: 10px;
}

.slclu-ghost__on {
  font-size: 9.5px;
  letter-spacing: 0.04em;
}

.slclu-ghost__proc {
  fill: var(--slclu-lens-ink);
  font-size: 12px;
  font-style: italic;
  font-weight: 600;
}

/* ---- Legend and panel ---- */

.slclu-legend {
  display: flex;
  flex-wrap: wrap;
  gap: 6px 18px;
  padding: 10px 2px 0;
  color: var(--slclu-muted);
  font-size: 12.5px;
}

.slclu-legend span {
  display: inline-flex;
  align-items: center;
  gap: 6px;
}

.slclu-key {
  display: inline-block;
  width: 14px;
  height: 10px;
  border-radius: 3px;
}

.slclu-key--dynamo {
  border: 1.75px solid var(--slclu-green);
}

.slclu-key--kuberay {
  border: 1.75px solid var(--slclu-violet);
}

.slclu-key--training {
  background: var(--slclu-amber);
}

.slclu-key--inference {
  background: var(--slclu-green);
}

.slclu-key--free {
  border: 1.25px solid var(--slclu-faint);
}

.slclu-panel {
  min-height: 120px;
  padding: 12px 2px 4px;
}

.slclu-panel__title {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 4px 8px;
  margin: 0;
  color: var(--slclu-text);
  font-size: 15px;
  font-weight: 700;
}

.slclu-panel__group {
  color: var(--slclu-lens-ink);
  font-size: 11px;
  letter-spacing: 0.08em;
  text-transform: uppercase;
}

.slclu-panel__text {
  margin: 4px 0 0;
  color: var(--slclu-text);
  font-size: 14.5px;
}

.slclu-panel__more {
  margin: 6px 0 0;
  color: var(--slclu-muted);
  font-size: 14px;
}

.slclu-panel__more code {
  font-size: 0.92em;
}

.slclu-steps {
  display: grid;
  gap: 2px;
  margin: 10px 0 0;
  padding: 0;
  list-style: none;
}

.slclu-steps li {
  margin: 0;
  padding: 0;
}

.slclu-step {
  display: flex;
  align-items: flex-start;
  gap: 10px;
  width: 100%;
  margin: 0;
  padding: 5px 8px;
  border: 1px solid transparent;
  border-radius: 8px;
  background: transparent;
  color: var(--slclu-text);
  font: inherit;
  font-size: 14px;
  line-height: 1.5;
  text-align: left;
  cursor: pointer;
  transition: background-color 0.15s ease, border-color 0.15s ease;
}

.slclu-step:hover,
.slclu-step.is-active {
  background: var(--slclu-lens-tint);
}

.slclu-step[aria-pressed="true"] {
  border-color: var(--slclu-lens);
}

.slclu-step:focus-visible {
  outline: 2px solid var(--slclu-lens);
  outline-offset: 1px;
}

.slclu-step__num {
  display: inline-grid;
  flex: none;
  place-items: center;
  width: 20px;
  height: 20px;
  margin-top: 1px;
  border-radius: 50%;
  background: var(--slclu-lens);
  color: var(--slclu-lens-on);
  font-size: 11.5px;
  font-weight: 700;
  line-height: 1;
}

.slclu-start {
  margin: 10px 0 0;
  padding: 6px 14px;
  border: 1px solid var(--slclu-green);
  border-radius: 999px;
  background: var(--slclu-green-tint);
  color: var(--slclu-green-ink);
  font: inherit;
  font-size: 13.5px;
  font-weight: 700;
  cursor: pointer;
}

.slclu-start:hover {
  background: var(--slclu-green);
  color: #000000;
}

.slclu-start:focus-visible {
  outline: 2px solid var(--slclu-green);
  outline-offset: 2px;
}

@keyframes slclu-draw {
  to {
    stroke-dashoffset: 0;
  }
}

@keyframes slclu-fade {
  from {
    opacity: 0;
  }

  to {
    opacity: 1;
  }
}

@keyframes slclu-tip-in {
  from {
    opacity: 0;
    transform: translateY(-3px);
  }

  to {
    opacity: 1;
    transform: none;
  }
}

@media (prefers-reduced-motion: reduce) {
  .slclu-term,
  .slclu-frame,
  .slclu-box__bg,
  .slclu-object rect,
  .slclu-you rect,
  .slclu-pod,
  .slclu-pod__box,
  .slclu-pod__halo,
  .slclu-proc__lit,
  .slclu-flow__step,
  .slclu-flow__mark,
  .slclu-step {
    transition: none;
  }

  .slclu-arrow path {
    animation: none;
    stroke-dasharray: none;
    stroke-dashoffset: 0;
    transition: none;
  }

  .slclu-arrow--dashed path {
    stroke-dasharray: 5 4;
  }

  .slclu-arrow polygon,
  .slclu-flow__mark > *,
  .slclu-ghost,
  .slclu-tip {
    animation: none;
  }
}
`;

export function SlimeClusterMapStyles() {
  return <style dangerouslySetInnerHTML={{ __html: SLIME_CLUSTER_MAP_CSS }} />;
}

export default SlimeClusterMapStyles;
