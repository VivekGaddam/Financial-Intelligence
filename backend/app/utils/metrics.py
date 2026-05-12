from prometheus_client import Counter, Histogram, Gauge, start_http_server
import structlog

logger = structlog.get_logger()

# Metrics
agent_requests = Counter("finai_agent_requests_total", "Total agent requests", ["agent_name"])
agent_latency = Histogram("finai_agent_latency_seconds", "Agent latency", ["agent_name"])
hallucination_score = Gauge("finai_hallucination_score", "Latest hallucination score")
human_review_queue = Gauge("finai_human_review_queue_size", "Human review queue size")
confidence_score = Histogram("finai_confidence_score", "Confidence score distribution")
token_usage = Counter("finai_token_usage_total", "Total tokens used", ["model"])


def init_metrics():
    try:
        start_http_server(8001)
        logger.info("Prometheus metrics server started on :8001")
    except Exception as e:
        logger.warning("Could not start metrics server", error=str(e))


def record_agent_call(agent_name: str, latency: float, confidence: float):
    agent_requests.labels(agent_name=agent_name).inc()
    agent_latency.labels(agent_name=agent_name).observe(latency)
    confidence_score.observe(confidence)
