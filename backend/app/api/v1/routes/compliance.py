from fastapi import APIRouter, Depends
from pydantic import BaseModel
from langchain_openai import ChatOpenAI
from langchain_core.messages import HumanMessage
import json

from app.config import settings
from app.api.v1.routes.auth import get_current_user

router = APIRouter()

REGULATION_RULES = {
    "SEBI": [
        "Insider trading prohibition (SEBI PIT Regulations 2015)",
        "Disclosure of substantial acquisition (Takeover Code)",
        "Related party transaction disclosure",
        "Prohibition on market manipulation",
        "KYC and AML compliance",
    ],
    "SEC": [
        "Material non-public information prohibition (Rule 10b-5)",
        "Sarbanes-Oxley internal controls (Section 302, 404)",
        "Fair disclosure (Regulation FD)",
        "Short sale reporting obligations",
        "Beneficial ownership reporting (Schedule 13D/G)",
    ],
    "RBI": [
        "Foreign exchange management (FEMA)",
        "Priority sector lending norms",
        "Capital adequacy ratio (Basel III)",
        "KYC/AML/CFT guidelines",
        "Loan classification and provisioning norms",
    ],
}


class ComplianceRequest(BaseModel):
    text: str
    regulation: str = "SEBI"
    document_id: str | None = None


@router.post("/check")
async def check_compliance(req: ComplianceRequest, current_user=Depends(get_current_user)):
    llm = ChatOpenAI(model=settings.STRONG_MODEL, temperature=0)
    rules = REGULATION_RULES.get(req.regulation, REGULATION_RULES["SEBI"])
    rules_text = "\n".join(f"- {r}" for r in rules)

    prompt = f"""You are a {req.regulation} compliance expert for Indian/US financial markets.

Analyze the following text for compliance violations or warnings against {req.regulation} regulations.

Key {req.regulation} rules to check:
{rules_text}

Text to analyze:
{req.text[:3000]}

Respond ONLY with a valid JSON object (no markdown, no code blocks):
{{
  "passed": true/false,
  "confidence": 0.0-1.0,
  "violations": [
    {{"rule": "rule name", "description": "what violation was found", "source": "regulation section"}}
  ],
  "warnings": [
    {{"description": "potential concern"}}
  ],
  "agent_reasoning": "brief explanation of your analysis"
}}"""

    response = await llm.ainvoke([HumanMessage(content=prompt)])
    
    try:
        result = json.loads(response.content.strip())
    except json.JSONDecodeError:
        # Fallback
        result = {
            "passed": True,
            "confidence": 0.5,
            "violations": [],
            "warnings": [{"description": "Could not parse structured response"}],
            "agent_reasoning": response.content,
        }

    return result
