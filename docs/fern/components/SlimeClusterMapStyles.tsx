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
 * inference, amber for Slime and training, violet for Ray and KubeRay, and
 * slate gray for Kubernetes itself. Every Pod, process, and object takes its
 * owner's color through the slclu-own classes, so the overview reads without
 * a selection. A selection sets --slclu-lens on the root from its lens class:
 * blue for Kubernetes terms, green, violet, or amber otherwise. The path
 * arrows, packets, step numbers, and focus rings take that color, and every
 * part outside the selection is blurred and darkened. Fern sets the dark
 * theme as a .dark class on the root element.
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
  --slclu-wire: #9aa3ae;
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
  --slclu-slate: #64748b;
  --slclu-slate-ink: #374151;
  --slclu-slate-tint: #f2f4f7;
  --slclu-tip-bg: #1f2328;
  --slclu-tip-text: #f3f4f6;
  --slclu-lens: var(--slclu-blue);
  --slclu-lens-ink: var(--slclu-blue-ink);
  --slclu-lens-tint: var(--slclu-blue-tint);
  --slclu-lens-on: #ffffff;
  --slclu-travel: 1.1s;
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
  --slclu-wire: #6b7280;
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
  --slclu-slate: #8b96a5;
  --slclu-slate-ink: #cbd5e1;
  --slclu-slate-tint: #161a20;
  --slclu-tip-bg: #2a2f36;
  --slclu-lens-on: #000000;
}

.slclu *,
.slclu *::before,
.slclu *::after {
  box-sizing: border-box;
}

.slclu--green {
  --slclu-lens: var(--slclu-green);
  --slclu-lens-ink: var(--slclu-green-ink);
  --slclu-lens-tint: var(--slclu-green-tint);
  --slclu-lens-on: #000000;
}

.slclu--violet {
  --slclu-lens: var(--slclu-violet);
  --slclu-lens-ink: var(--slclu-violet-ink);
  --slclu-lens-tint: var(--slclu-violet-tint);
}

.slclu--amber {
  --slclu-lens: var(--slclu-amber);
  --slclu-lens-ink: var(--slclu-amber-ink);
  --slclu-lens-tint: var(--slclu-amber-tint);
  --slclu-lens-on: #000000;
}

/* Owner colors. Pods, processes, and objects each carry one of these. */

.slclu-own--dynamo {
  --slclu-own: var(--slclu-green);
  --slclu-own-ink: var(--slclu-green-ink);
  --slclu-own-tint: var(--slclu-green-tint);
}

.slclu-own--slime {
  --slclu-own: var(--slclu-amber);
  --slclu-own-ink: var(--slclu-amber-ink);
  --slclu-own-tint: var(--slclu-amber-tint);
}

.slclu-own--kuberay {
  --slclu-own: var(--slclu-violet);
  --slclu-own-ink: var(--slclu-violet-ink);
  --slclu-own-tint: var(--slclu-violet-tint);
}

.slclu-own--kubernetes {
  --slclu-own: var(--slclu-slate);
  --slclu-own-ink: var(--slclu-slate-ink);
  --slclu-own-tint: var(--slclu-slate-tint);
}

/* ---- Term and flow buttons, and their tooltip ---- */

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

.slclu-terms__label {
  margin-right: 2px;
  color: var(--slclu-muted);
  font-size: 11px;
  font-weight: 700;
  letter-spacing: 0.08em;
  text-transform: uppercase;
}

.slclu-terms__group--kubernetes .slclu-terms__label {
  color: var(--slclu-blue-ink);
}

.slclu-terms__group--dynamo .slclu-terms__label {
  color: var(--slclu-green-ink);
}

.slclu-terms__group--ray .slclu-terms__label {
  color: var(--slclu-violet-ink);
}

.slclu-term--blue {
  --slclu-group: var(--slclu-blue);
  --slclu-group-ink: var(--slclu-blue-ink);
  --slclu-group-tint: var(--slclu-blue-tint);
}

.slclu-term--green {
  --slclu-group: var(--slclu-green);
  --slclu-group-ink: var(--slclu-green-ink);
  --slclu-group-tint: var(--slclu-green-tint);
}

.slclu-term--violet {
  --slclu-group: var(--slclu-violet);
  --slclu-group-ink: var(--slclu-violet-ink);
  --slclu-group-tint: var(--slclu-violet-tint);
}

.slclu-term--amber {
  --slclu-group: var(--slclu-amber);
  --slclu-group-ink: var(--slclu-amber-ink);
  --slclu-group-tint: var(--slclu-amber-tint);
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

.slclu-terms__group--flows .slclu-term {
  border-color: var(--slclu-group);
  border-style: dashed;
}

.slclu-term:hover {
  border-color: var(--slclu-group);
}

.slclu-term[aria-pressed="true"] {
  border-color: var(--slclu-group);
  border-style: solid;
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

.slclu-tip--blue .slclu-tip__term {
  color: #93c5fd;
}

.slclu-tip--green .slclu-tip__term {
  color: #a6dc4f;
}

.slclu-tip--violet .slclu-tip__term {
  color: #c4b5fd;
}

.slclu-tip--amber .slclu-tip__term {
  color: #fbbf24;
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

/* Everything that a selection can push into the background. */
.slclu-you,
.slclu-group,
.slclu-box,
.slclu-engines,
.slclu-object,
.slclu-file,
.slclu-pod,
.slclu-proc,
.slclu-flows {
  transition: opacity 0.35s ease, filter 0.35s ease;
}

.slclu .is-dim {
  opacity: 0.3;
  filter: blur(1.4px) grayscale(0.85);
}

.slclu.has-sel .slclu-flows {
  opacity: 0.12;
  filter: blur(1.2px) grayscale(1);
}

.slclu-line-label {
  transition: opacity 0.25s ease;
}

.slclu.has-sel .slclu-line-label {
  opacity: 0;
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
  transition: stroke 0.25s ease, stroke-width 0.25s ease, fill 0.25s ease;
}

/* The control plane is background: low contrast until a path uses it. */
.slclu-box--control .slclu-box__bg {
  fill: var(--slclu-slate-tint);
  stroke: var(--slclu-slate);
  stroke-opacity: 0.4;
  stroke-dasharray: 5 4;
}

.slclu-box--control .slclu-zone-label {
  opacity: 0.8;
}

/* A CPU node is a thin dashed lane: all it says is that any node can run these Pods. */
.slclu-box--lane .slclu-box__bg {
  fill: none;
  stroke: var(--slclu-slate);
  stroke-opacity: 0.5;
  stroke-width: 1;
  stroke-dasharray: 3 3;
}

/* It sits in a gap that the lane leaves in its top border. */
.slclu-lane__label {
  fill: var(--slclu-muted);
  font-size: 8.5px;
  font-weight: 700;
  letter-spacing: 0.12em;
}

/* A GPU node is the solid, detailed box: its Pods, its GPUs, and who uses each GPU. */
.slclu-box--gpu .slclu-box__bg {
  fill: var(--slclu-surface);
  stroke: var(--slclu-slate);
  stroke-opacity: 0.75;
  stroke-width: 1.5;
}

.slclu-gpu-label {
  fill: var(--slclu-slate-ink);
}

.slclu-box--volume .slclu-box__bg {
  fill: var(--slclu-surface);
  stroke: var(--slclu-slate);
  stroke-opacity: 0.6;
  stroke-dasharray: 5 4;
}

.slclu-sub {
  fill: var(--slclu-surface);
  fill-opacity: 0.7;
  stroke: var(--slclu-rule);
  stroke-width: 1;
}

.slclu-api {
  fill: var(--slclu-muted);
  font-size: 12.5px;
  font-weight: 700;
}

.slclu-cpnode rect {
  fill: var(--slclu-surface);
  stroke: var(--slclu-slate);
  stroke-opacity: 0.7;
  stroke-width: 1;
}

.slclu-cpnode line {
  stroke: var(--slclu-slate);
  stroke-opacity: 0.6;
  stroke-width: 1;
}

.slclu-cpnote {
  fill: var(--slclu-muted);
  font-size: 10.5px;
  font-style: italic;
}

/* The two sides, after the system-design diagram: KubeRay's and Dynamo's. */
.slclu-group__bg {
  fill: var(--slclu-own-tint);
  fill-opacity: 0.55;
  stroke: var(--slclu-own);
  stroke-opacity: 0.55;
  stroke-width: 1.25;
}

.slclu-group__name {
  fill: var(--slclu-own-ink);
  font-size: 11px;
  font-weight: 700;
  letter-spacing: 0.12em;
}

.slclu-group__role {
  fill: var(--slclu-muted);
  font-size: 11.5px;
  font-style: italic;
  font-weight: 400;
  letter-spacing: normal;
}

.slclu-frame.is-lit,
.slclu-box.is-lit .slclu-box__bg,
.slclu-box.is-pulse .slclu-box__bg {
  stroke: var(--slclu-lens);
  stroke-opacity: 1;
  stroke-width: 2.75;
  stroke-dasharray: none;
}

.slclu-box.is-lit .slclu-box__bg,
.slclu-box.is-pulse .slclu-box__bg {
  fill: var(--slclu-lens-tint);
}

.slclu-box.is-pulse .slclu-box__bg {
  transition-delay: var(--slclu-travel);
}

.slclu-object rect {
  fill: var(--slclu-own-tint);
  stroke: var(--slclu-own);
  stroke-width: 1;
  transition: stroke 0.2s ease, stroke-width 0.2s ease;
}

.slclu-object text {
  fill: var(--slclu-own-ink);
  font-family: RobotoMono, ui-monospace, monospace;
  font-size: 10.5px;
  font-weight: 700;
}

.slclu-object.is-lit rect,
.slclu-object.is-pulse rect {
  stroke: var(--slclu-lens);
  stroke-width: 2.25;
}

.slclu-object.is-pulse rect {
  transition-delay: var(--slclu-travel);
}

.slclu-bay rect {
  stroke-width: 1.25;
  transition: stroke 0.2s ease, stroke-width 0.2s ease;
}

.slclu-bay--training rect {
  fill: var(--slclu-amber);
  stroke: var(--slclu-amber);
}

.slclu-bay--inference rect {
  fill: var(--slclu-green);
  stroke: var(--slclu-green);
}

.slclu-bay--free rect {
  fill: var(--slclu-panel);
  stroke: var(--slclu-faint);
  stroke-dasharray: 3 2;
}

.slclu-bay__index {
  font-family: RobotoMono, ui-monospace, monospace;
  font-size: 9px;
  font-weight: 700;
  letter-spacing: 0.04em;
}

.slclu-bay__job {
  font-size: 10.5px;
  font-weight: 700;
}

.slclu-bay--training text,
.slclu-bay--inference text {
  fill: #000000;
}

.slclu-bay--free text {
  fill: var(--slclu-muted);
}

.slclu-bay--free .slclu-bay__job {
  font-weight: 400;
  font-style: italic;
}

.slclu-bay.is-lit rect,
.slclu-bay.is-pulse rect {
  stroke: var(--slclu-lens-ink);
  stroke-width: 2.5;
}

.slclu-bay.is-pulse rect {
  transition-delay: var(--slclu-travel);
}

.slclu-bay__job--was {
  animation: slclu-fade-out 0.3s ease-in var(--slclu-travel) both;
}

.slclu-bay__job--new {
  animation: slclu-fade-in 0.4s ease-out var(--slclu-travel) both;
}

.slclu-conn {
  stroke-width: 2;
  stroke-linecap: round;
}

.slclu-conn--training {
  stroke: var(--slclu-amber);
}

.slclu-conn--inference {
  stroke: var(--slclu-green);
}

.slclu-file rect {
  fill: var(--slclu-panel);
  stroke: var(--slclu-rule);
  stroke-width: 1;
  transition: stroke 0.2s ease, fill 0.2s ease;
}

.slclu-file text {
  fill: var(--slclu-muted);
  font-family: RobotoMono, ui-monospace, monospace;
  font-size: 10.5px;
}

.slclu-file--new rect,
.slclu-file.is-lit rect,
.slclu-file.is-pulse rect {
  fill: var(--slclu-lens-tint);
  stroke: var(--slclu-lens);
  stroke-width: 1.5;
}

.slclu-file--new text,
.slclu-file.is-lit text {
  fill: var(--slclu-lens-ink);
  font-weight: 700;
}

.slclu-file.is-pulse rect {
  transition-delay: var(--slclu-travel);
}

.slclu-engines {
  fill: none;
  stroke: var(--slclu-green);
  stroke-opacity: 0.6;
  stroke-width: 1;
  stroke-dasharray: 4 4;
}

.slclu-pod__box {
  fill: var(--slclu-surface);
  stroke: var(--slclu-own);
  stroke-width: 1.75;
  transition: stroke-width 0.2s ease;
}

.slclu-pod__halo {
  fill: none;
  stroke: var(--slclu-lens);
  stroke-width: 9;
  opacity: 0;
  transition: opacity 0.25s ease;
}

.slclu-pod.is-lit .slclu-pod__box,
.slclu-pod.is-pulse .slclu-pod__box {
  stroke-width: 2.5;
}

.slclu-pod.is-lit .slclu-pod__halo {
  opacity: 0.24;
}

.slclu-pod.is-pulse .slclu-pod__halo {
  opacity: 0.32;
  transition-delay: var(--slclu-travel);
}

.slclu-pod__name {
  fill: var(--slclu-own-ink);
  font-family: RobotoMono, ui-monospace, monospace;
  font-size: 10px;
  font-weight: 700;
}

.slclu-pod--compact .slclu-pod__name {
  font-size: 9.5px;
}

.slclu-pod--compact .slclu-proc__name {
  font-size: 11.5px;
}

.slclu-pod--compact .slclu-chip text {
  font-size: 8.5px;
}

.slclu-proc__bg {
  fill: var(--slclu-own-tint);
}

.slclu-proc__lit {
  fill: none;
  stroke: var(--slclu-lens);
  stroke-width: 1.75;
  opacity: 0;
  transition: opacity 0.25s ease;
}

.slclu-proc.is-lit .slclu-proc__lit {
  opacity: 1;
}

.slclu-proc.is-pulse .slclu-proc__lit {
  opacity: 1;
  transition-delay: var(--slclu-travel);
}

.slclu-proc__name {
  fill: var(--slclu-text);
  font-size: 12px;
  font-weight: 600;
}

.slclu-proc__note {
  fill: var(--slclu-own-ink);
  font-size: 11px;
  font-style: italic;
}

.slclu-chip rect {
  fill: var(--slclu-surface);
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

/* Parts that a path creates or deletes: dashed while they don't exist. */

.slclu-pod,
.slclu-object,
.slclu-file {
  transform-box: fill-box;
  transform-origin: center;
}

.slclu-pod.is-ghost,
.slclu-pod.is-gone,
.slclu-object.is-ghost,
.slclu-object.is-gone,
.slclu-file.is-ghost,
.slclu-file.is-gone {
  opacity: 0.22;
}

.slclu-pod.is-ghost .slclu-pod__box,
.slclu-pod.is-gone .slclu-pod__box,
.slclu-object.is-ghost rect,
.slclu-object.is-gone rect,
.slclu-file.is-ghost rect {
  fill: none;
  stroke-dasharray: 5 4;
}

.slclu-pod.is-ghost .slclu-proc,
.slclu-pod.is-gone .slclu-proc {
  opacity: 0.4;
}

.slclu-box.is-ghost {
  opacity: 0.35;
}

.slclu-box.is-ghost .slclu-box__bg {
  fill: none;
}

.slclu-pod.is-born,
.slclu-object.is-born,
.slclu-file.is-born {
  animation: slclu-born 0.55s cubic-bezier(0.2, 0.9, 0.3, 1.25) var(--slclu-travel) both;
}

.slclu-box.is-born {
  animation: slclu-fade-in 0.6s ease-out var(--slclu-travel) both;
}

.slclu .is-born.is-first {
  animation-delay: 0s;
}

.slclu-pod.is-dying,
.slclu-object.is-dying {
  animation: slclu-dying 0.8s ease-in 0.3s both;
}

/* ---- The paths that the overview always shows ---- */

.slclu-line path {
  fill: none;
  stroke-width: 1.75;
  stroke-linejoin: round;
}

.slclu-line--control path {
  stroke-dasharray: 6 4;
}

.slclu-line--manage path {
  stroke-width: 1.5;
  stroke-dasharray: 1.5 3;
  stroke-linecap: round;
}

.slclu-line--manage {
  opacity: 0.75;
}

.slclu-line--green path {
  stroke: var(--slclu-green);
}

.slclu-line--green polygon {
  fill: var(--slclu-green);
}

.slclu-line--amber path {
  stroke: var(--slclu-amber);
}

.slclu-line--amber polygon {
  fill: var(--slclu-amber);
}

.slclu-line--violet path {
  stroke: var(--slclu-violet);
}

.slclu-line--violet polygon {
  fill: var(--slclu-violet);
}

.slclu-line--gray path {
  stroke: var(--slclu-wire);
}

.slclu-line--gray polygon {
  fill: var(--slclu-wire);
}

.slclu-line-label {
  font-family: RobotoMono, ui-monospace, monospace;
  font-size: 10.5px;
  font-weight: 700;
  paint-order: stroke;
  stroke: var(--slclu-panel);
  stroke-width: 4px;
  stroke-linejoin: round;
}

.slclu-line-label--green {
  fill: var(--slclu-green-ink);
}

.slclu-line-label--amber {
  fill: var(--slclu-amber-ink);
}

.slclu-line-label--violet {
  fill: var(--slclu-violet-ink);
}

/* ---- A selection's path ---- */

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
  stroke-width: 2.5;
  stroke-linejoin: round;
  transition: stroke-width 0.2s ease;
}

.slclu-arrow polygon {
  fill: var(--slclu-lens);
}

.slclu-arrow--dashed path {
  stroke-dasharray: 6 4;
}

.slclu-flow__step.is-current .slclu-arrow path {
  stroke-dasharray: 1 1;
  stroke-dashoffset: 1;
  animation: slclu-draw var(--slclu-travel) linear forwards;
}

.slclu-flow__step.is-current .slclu-arrow--dashed path {
  stroke-dasharray: 6 4;
  stroke-dashoffset: 0;
  animation: slclu-fade-in 0.4s ease-out both;
}

.slclu-flow__step.is-current .slclu-arrow polygon {
  animation: slclu-fade-in 0.2s ease-out calc(var(--slclu-travel) - 0.15s) both;
}

.slclu-flow__step.is-active .slclu-arrow path {
  stroke-width: 3.25;
}

.slclu-flow__mark.is-current > * {
  animation: slclu-fade-in 0.3s ease-out 0.1s both;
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

.slclu-packet rect,
.slclu-packet circle {
  fill: var(--slclu-lens);
  stroke: var(--slclu-surface);
  stroke-width: 1.5;
}

.slclu-packet text {
  fill: var(--slclu-lens-on);
  font-family: RobotoMono, ui-monospace, monospace;
  font-size: 9.5px;
  font-weight: 700;
}

.slclu-packet--once {
  animation: slclu-packet-life calc(var(--slclu-travel) + 0.45s) linear both;
}

.slclu-ghost {
  animation: slclu-fade-in 0.35s ease-out both;
}

/* The free GPUs that a bigger run's Ray worker Pods would use, outlined so they stay visible. */
.slclu-ghost__box {
  fill: none;
  stroke: var(--slclu-lens);
  stroke-width: 1.5;
  stroke-dasharray: 5 4;
}

.slclu-ghost__name {
  fill: var(--slclu-lens-ink);
  font-family: RobotoMono, ui-monospace, monospace;
  font-size: 9.5px;
  font-weight: 700;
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
  background: var(--slclu-green-tint);
}

.slclu-key--slime {
  border: 1.75px solid var(--slclu-amber);
  background: var(--slclu-amber-tint);
}

.slclu-key--kuberay {
  border: 1.75px solid var(--slclu-violet);
  background: var(--slclu-violet-tint);
}

.slclu-key--kubernetes {
  border: 1.75px dashed var(--slclu-slate);
  background: var(--slclu-slate-tint);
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

.slclu-key-line {
  width: 22px;
  height: 10px;
}

.slclu-key-line path {
  fill: none;
  stroke: var(--slclu-muted);
  stroke-width: 1.75;
}

.slclu-key-line polygon {
  fill: var(--slclu-muted);
}

.slclu-key-line--dashed path {
  stroke-dasharray: 4 3;
}

.slclu-key-line--dotted path {
  stroke-dasharray: 1.5 2.5;
  stroke-linecap: round;
}

.slclu-panel {
  min-height: 120px;
  padding: 12px 2px 4px;
}

.slclu-panel__head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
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

.slclu-replay {
  flex: none;
  margin: 0;
  padding: 4px 12px;
  border: 1px solid var(--slclu-lens);
  border-radius: 999px;
  background: var(--slclu-surface);
  color: var(--slclu-lens-ink);
  font: inherit;
  font-size: 13px;
  font-weight: 700;
  line-height: 1.4;
  white-space: nowrap;
  cursor: pointer;
}

.slclu-replay:hover {
  background: var(--slclu-lens-tint);
}

.slclu-replay:focus-visible {
  outline: 2px solid var(--slclu-lens);
  outline-offset: 2px;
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
  transition: background-color 0.15s ease, border-color 0.15s ease, opacity 0.3s ease;
}

.slclu-step:hover,
.slclu-step.is-active,
.slclu-step.is-current {
  background: var(--slclu-lens-tint);
}

.slclu-step.is-current {
  border-color: var(--slclu-lens);
}

.slclu-step.is-upcoming {
  opacity: 0.5;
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

.slclu-starts {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin: 10px 0 0;
}

.slclu-start {
  margin: 0;
  padding: 6px 14px;
  border: 1px solid var(--slclu-start);
  border-radius: 999px;
  background: var(--slclu-start-tint);
  color: var(--slclu-start-ink);
  font: inherit;
  font-size: 13.5px;
  font-weight: 700;
  cursor: pointer;
}

.slclu-start--green {
  --slclu-start: var(--slclu-green);
  --slclu-start-ink: var(--slclu-green-ink);
  --slclu-start-tint: var(--slclu-green-tint);
}

.slclu-start--amber {
  --slclu-start: var(--slclu-amber);
  --slclu-start-ink: var(--slclu-amber-ink);
  --slclu-start-tint: var(--slclu-amber-tint);
}

.slclu-start:hover {
  background: var(--slclu-start);
  color: #000000;
}

.slclu-start:focus-visible {
  outline: 2px solid var(--slclu-start);
  outline-offset: 2px;
}

@keyframes slclu-draw {
  to {
    stroke-dashoffset: 0;
  }
}

@keyframes slclu-fade-in {
  from {
    opacity: 0;
  }

  to {
    opacity: 1;
  }
}

@keyframes slclu-born {
  from {
    opacity: 0.22;
    transform: scale(0.9);
  }

  to {
    opacity: 1;
    transform: none;
  }
}

@keyframes slclu-fade-out {
  from {
    opacity: 1;
  }

  to {
    opacity: 0;
  }
}

@keyframes slclu-dying {
  to {
    opacity: 0.22;
  }
}

@keyframes slclu-packet-life {
  0% {
    opacity: 0;
  }

  8% {
    opacity: 1;
  }

  76% {
    opacity: 1;
  }

  100% {
    opacity: 0;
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
  .slclu-file rect,
  .slclu-you,
  .slclu-you rect,
  .slclu-group,
  .slclu-box,
  .slclu-bay rect,
  .slclu-engines,
  .slclu-object,
  .slclu-file,
  .slclu-pod,
  .slclu-proc,
  .slclu-flows,
  .slclu-pod__box,
  .slclu-pod__halo,
  .slclu-proc__lit,
  .slclu-flow__step,
  .slclu-flow__mark,
  .slclu-step {
    transition: none;
  }

  .slclu-flow__step.is-current .slclu-arrow path {
    animation: none;
    stroke-dasharray: none;
    stroke-dashoffset: 0;
  }

  .slclu-flow__step.is-current .slclu-arrow--dashed path {
    stroke-dasharray: 6 4;
  }

  .slclu-arrow polygon,
  .slclu-flow__mark > *,
  .slclu-flow__step.is-current .slclu-arrow polygon,
  .slclu-flow__step.is-current .slclu-arrow--dashed path,
  .slclu-flow__mark.is-current > *,
  .slclu-ghost,
  .slclu-tip,
  .slclu-pod.is-born,
  .slclu-object.is-born,
  .slclu-file.is-born,
  .slclu-box.is-born,
  .slclu-pod.is-dying,
  .slclu-object.is-dying,
  .slclu-bay__job--new {
    animation: none;
  }

  .slclu-bay__job--was {
    display: none;
  }

  .slclu-packet {
    display: none;
  }
}
`;

export function SlimeClusterMapStyles() {
  return <style dangerouslySetInnerHTML={{ __html: SLIME_CLUSTER_MAP_CSS }} />;
}

export default SlimeClusterMapStyles;
