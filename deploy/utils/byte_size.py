# SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
# SPDX-License-Identifier: Apache-2.0

"""Parse Kubernetes-style byte quantities such as 512Mi or 1.5Gi."""

_MULTIPLIERS = {
    "": 1,
    "K": 1000,
    "M": 1000**2,
    "G": 1000**3,
    "T": 1000**4,
    "Ki": 1000,
    "Mi": 1000**2,
    "Gi": 1000**3,
    "Ti": 1000**4,
}


def parse_byte_size(value: str) -> int:
    """Return the number of bytes in a quantity like ``"512Mi"`` or ``"2G"``."""
    value = value.strip()
    number = value.rstrip("KMGTi")
    suffix = value[len(number) :]
    if suffix not in _MULTIPLIERS:
        raise ValueError(f"unknown byte size suffix in {value!r}")
    return int(float(number) * _MULTIPLIERS[suffix])
