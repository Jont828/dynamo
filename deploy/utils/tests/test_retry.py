# SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
# SPDX-License-Identifier: Apache-2.0

import pytest

from deploy.utils import retry as retry_mod


def test_returns_first_success(monkeypatch):
    monkeypatch.setattr(retry_mod.time, "sleep", lambda seconds: None)
    assert retry_mod.retry(lambda: 42) == 42


def test_retries_then_succeeds(monkeypatch):
    sleeps = []
    monkeypatch.setattr(retry_mod.time, "sleep", sleeps.append)
    outcomes = iter([ValueError("first"), ValueError("second"), 7])

    def flaky():
        outcome = next(outcomes)
        if isinstance(outcome, Exception):
            raise outcome
        return outcome

    assert retry_mod.retry(flaky, attempts=3, delay=1.0, backoff=2.0) == 7
    assert sleeps == [1.0, 2.0]


def test_gives_up_with_the_last_error(monkeypatch):
    monkeypatch.setattr(retry_mod.time, "sleep", lambda seconds: None)

    def down():
        raise RuntimeError("api server down")

    with pytest.raises(RuntimeError, match="api server down"):
        retry_mod.retry(down, attempts=2)
