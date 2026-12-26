from unittest.mock import patch

import pytest
from opentelemetry.sdk.trace import TracerProvider
from opentelemetry.sdk.trace.export import SimpleSpanProcessor
from opentelemetry.sdk.trace.export.in_memory_span_exporter import InMemorySpanExporter

from publish.atlas.telemetry import parent, span


def test_cross_process_trace_and_redaction():
    provider = TracerProvider()
    exporter = InMemorySpanExporter()
    provider.add_span_processor(SimpleSpanProcessor(exporter))
    with patch(
        "publish.atlas.telemetry.trace.get_tracer",
        return_value=provider.get_tracer("test"),
    ):
        with span("http", request_id="demo"):
            carrier = parent()
        with pytest.raises(ValueError), span("execution", carrier, job_id="demo"):
            raise ValueError("private credential")
    first, second = exporter.get_finished_spans()
    assert (
        first.context
        and second.context
        and first.context.trace_id == second.context.trace_id
    )
    assert first.context == second.parent or (
        second.parent and first.context.span_id == second.parent.span_id
    )
    assert "private credential" not in second.to_json()
    provider.shutdown()
