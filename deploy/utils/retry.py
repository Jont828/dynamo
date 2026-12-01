# SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
# SPDX-License-Identifier: Apache-2.0

"""Retry helper for flaky Kubernetes API calls in the deploy utilities."""

import time
from typing import Callable, Tuple, Type, TypeVar

T = TypeVar("T")


def retry(
    fn: Callable[[], T],
    attempts: int = 3,
    delay: float = 1.0,
    backoff: float = 2.0,
    exceptions: Tuple[Type[BaseException], ...] = (Exception,),
) -> T:
    """Call ``fn`` until it succeeds, retrying on ``exceptions``.

    ``attempts`` is the total number of calls. The wait before retry ``n``
    is ``delay * backoff ** (n - 1)`` seconds.
    """
    last_error = None
    for attempt in range(attempts + 1):
        try:
            return fn()
        except exceptions as err:
            last_error = err
            time.sleep(delay * backoff**attempt)
    raise last_error
