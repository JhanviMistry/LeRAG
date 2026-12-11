"""The language model that writes answers.

A model is anything with a .model_id and a .generate(system, user) -> str method.
  FakeModel            - offline and deterministic: quotes the top passage. For building and testing only.
  BedrockConverseModel - any chat/reasoning model on AWS Bedrock via Converse (e.g., Nemotron 3, Claude).

Choose with the ANSWER_MODEL environment variable: "fake" (default) or "bedrock".
"""
import json
import os
import re

# The prompt format is defined in app/answering.py; the fake model reads the same format.
PASSAGE = re.compile(r'<passage id="(\d+)" source="[^"]*">(.*?)</passage>', re.DOTALL)


class FakeModel:
    """Quotes the first sentence of the top-ranked passage. No understanding, just plumbing."""

    model_id = "fake-extractive-v1"

    def generate(self, system: str, user: str) -> str:
        passages = PASSAGE.findall(user)
        if not passages:
            return json.dumps({"answer_found": False, "claims": []})
        passage_id, text = passages[0]
        text = " ".join(text.split())
        first_sentence = re.split(r"(?<=[.!?])\s+", text)[0]
        quote = first_sentence if len(first_sentence.split()) >= 3 else text
        return json.dumps({
            "answer_found": True,
            "claims": [{"text": quote, "source": int(passage_id), "quote": quote}],
        })


def _extract_text_from_converse(resp: dict) -> str:
    """Extract text blocks from a Bedrock Converse response, skipping reasoning blocks."""
    content_blocks = resp.get("output", {}).get("message", {}).get("content", [])
    text_parts = [
        block["text"]
        for block in content_blocks
        if isinstance(block, dict) and isinstance(block.get("text"), str)
    ]
    if not text_parts:
        raise RuntimeError("Bedrock Converse response contained no text content block")
    return "\n".join(text_parts)


class BedrockConverseModel:
    """Any Converse-compatible model on AWS Bedrock (such as NVIDIA Nemotron 3 or Claude).

    Requires BEDROCK_MODEL_ID to be set to an enabled model or inference profile ID
    in the target AWS_REGION.
    """

    def __init__(self, model_id: str | None = None, region: str | None = None):
        import boto3  # imported here so FakeModel works without boto3 installed
        self.model_id = model_id or os.environ.get("BEDROCK_MODEL_ID")
        if not self.model_id:
            raise ValueError("set BEDROCK_MODEL_ID to the Bedrock model you have access to")
        resolved_region = region or os.environ.get("AWS_REGION", "eu-west-2")
        self.client = boto3.client("bedrock-runtime", region_name=resolved_region)

    def generate(self, system: str, user: str) -> str:
        resp = self.client.converse(
            modelId=self.model_id,
            system=[{"text": system}],
            messages=[{"role": "user", "content": [{"text": user}]}],
            inferenceConfig={"maxTokens": 1000, "temperature": 0},
        )
        return _extract_text_from_converse(resp)


# Backwards-compatible alias in case external code or tests import BedrockClaudeModel.
BedrockClaudeModel = BedrockConverseModel


def get_model():
    kind = os.environ.get("ANSWER_MODEL", "fake").lower()
    if kind == "fake":
        return FakeModel()
    if kind == "bedrock":
        return BedrockConverseModel()
    raise ValueError(f"unknown ANSWER_MODEL {kind!r} (use 'fake' or 'bedrock')")