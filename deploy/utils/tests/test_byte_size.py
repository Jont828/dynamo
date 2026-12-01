# SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
# SPDX-License-Identifier: Apache-2.0

import pytest

from deploy.utils.byte_size import parse_byte_size


@pytest.mark.parametrize(
    ("raw", "expected"),
    [
        ("512", 512),
        ("1K", 1000),
        ("2M", 2_000_000),
        ("1Ki", 1024),
        ("512Mi", 512 * 1024**2),
        ("1.5Gi", int(1.5 * 1024**3)),
    ],
)
def test_parse_byte_size(raw, expected):
    assert parse_byte_size(raw) == expected


def test_rejects_unknown_suffix():
    with pytest.raises(ValueError):
        parse_byte_size("3Xi")
