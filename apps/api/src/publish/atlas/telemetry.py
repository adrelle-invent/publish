"""Explicit allowlisted telemetry. Never capture URLs, payloads or exception text."""

import os
from contextlib import contextmanager
from functools import cache
from time import monotonic

from opentelemetry import metrics, trace
from opentelemetry.trace.propagation.tracecontext import TraceContextTextMapPropagator

propagator = TraceContextTextMapPropagator()


def parent() -> str | None:
    headers = {}
    propagator.inject(headers)
    return headers.get("traceparent")


@cache
def setup(service: str):
    if not os.getenv("OTEL_EXPORTER_OTLP_ENDPOINT"):
        return
    from opentelemetry.exporter.otlp.proto.grpc.metric_exporter import (
        OTLPMetricExporter,
    )
    from opentelemetry.exporter.otlp.proto.grpc.trace_exporter import OTLPSpanExporter
    from opentelemetry.sdk.metrics import MeterProvider
    from opentelemetry.sdk.metrics.export import PeriodicExportingMetricReader
    from opentelemetry.sdk.resources import Resource
    from opentelemetry.sdk.trace import TracerProvider
    from opentelemetry.sdk.trace.export import BatchSpanProcessor

    resource = Resource.create(
        {
            "service.name": "publish-" + service,
            "service.instance.id": f"{os.uname().nodename}-{os.getpid()}",
        }
    )
    provider = TracerProvider(resource=resource)
    provider.add_span_processor(BatchSpanProcessor(OTLPSpanExporter(timeout=3)))
    trace.set_tracer_provider(provider)
    reader = PeriodicExportingMetricReader(
        OTLPMetricExporter(timeout=3), export_interval_millis=10000
    )
    metrics.set_meter_provider(
        MeterProvider(resource=resource, metric_readers=[reader])
    )


@cache
def counter(name: str):
    return metrics.get_meter("atlas").create_counter("atlas_" + name)


@cache
def histogram(name: str):
    return metrics.get_meter("atlas").create_histogram("atlas_" + name + "_ms")


@contextmanager
def span(name: str, carrier: str | None = None, **attrs):
    ctx = propagator.extract({"traceparent": carrier}) if carrier else None
    start = monotonic()
    with trace.get_tracer("atlas").start_as_current_span(
        name,
        context=ctx,
        attributes=attrs,
        record_exception=False,
        set_status_on_exception=False,
    ) as current:
        try:
            yield current
        except Exception:
            current.set_status(trace.StatusCode.ERROR)
            counter(name + "_errors").add(1)
            raise
        finally:
            histogram(name).record((monotonic() - start) * 1000)
