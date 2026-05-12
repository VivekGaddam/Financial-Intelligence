from fastapi import APIRouter, WebSocket, WebSocketDisconnect
from langchain_core.messages import HumanMessage
import json
import structlog

from app.core.agents.orchestrator import orchestrator

logger = structlog.get_logger()
router = APIRouter()


class ConnectionManager:
    def __init__(self):
        self.active: dict[str, WebSocket] = {}

    async def connect(self, ws: WebSocket, thread_id: str):
        await ws.accept()
        self.active[thread_id] = ws
        logger.info("WebSocket connected", thread_id=thread_id)

    def disconnect(self, thread_id: str):
        self.active.pop(thread_id, None)

    async def send(self, thread_id: str, data: dict):
        ws = self.active.get(thread_id)
        if ws:
            await ws.send_text(json.dumps(data))


manager = ConnectionManager()


@router.websocket("/agent/{thread_id}")
async def agent_websocket(ws: WebSocket, thread_id: str):
    """Real-time streaming of agent activity and responses."""
    await manager.connect(ws, thread_id)

    try:
        while True:
            raw = await ws.receive_text()
            data = json.loads(raw)
            query = data.get("query", "")

            if not query:
                continue

            # Stream agent start event
            await manager.send(thread_id, {
                "type": "agent_start",
                "thread_id": thread_id,
                "query": query,
            })

            # Stream individual agent updates
            async for event in orchestrator.graph.astream_events(
                {
                    "messages": [HumanMessage(content=query)],
                    "query": query,
                    "user_id": data.get("user_id", "anonymous"),
                    "thread_id": thread_id,
                    "next_agent": "",
                    "research_output": {},
                    "market_output": {},
                    "risk_output": {},
                    "compliance_output": {},
                    "strategy_output": {},
                    "execution_output": {},
                    "hallucination_check": {},
                    "final_response": {},
                    "confidence": 1.0,
                    "requires_human_review": False,
                    "audit_data": {},
                },
                config={"configurable": {"thread_id": thread_id}},
                version="v2",
            ):
                kind = event.get("event")
                name = event.get("name", "")

                if kind == "on_chain_start" and name in [
                    "supervisor", "research", "market", "risk",
                    "compliance", "strategy", "execution", "hallucination_guard"
                ]:
                    await manager.send(thread_id, {
                        "type": "agent_active",
                        "agent": name,
                        "status": "running",
                    })

                elif kind == "on_chain_end" and name in [
                    "supervisor", "research", "market", "risk",
                    "compliance", "strategy", "execution", "hallucination_guard"
                ]:
                    await manager.send(thread_id, {
                        "type": "agent_complete",
                        "agent": name,
                        "status": "done",
                    })

                elif kind == "on_chain_end" and name == "synthesize":
                    output = event.get("data", {}).get("output", {})
                    await manager.send(thread_id, {
                        "type": "final_response",
                        "response": output.get("final_response", {}),
                        "confidence": output.get("confidence", 1.0),
                        "requires_human_review": output.get("requires_human_review", False),
                    })

    except WebSocketDisconnect:
        manager.disconnect(thread_id)
        logger.info("WebSocket disconnected", thread_id=thread_id)
    except Exception as e:
        logger.error("WebSocket error", error=str(e))
        await manager.send(thread_id, {"type": "error", "message": str(e)})
        manager.disconnect(thread_id)
