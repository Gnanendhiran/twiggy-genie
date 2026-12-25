"""MCP Client used by the LangGraph Genie Agent and Evaluation Framework.

Guarantees Genie calls the exact same 8 MCP tools exposed to external assistants.
"""

from __future__ import annotations

import json
import time
from typing import Any

import httpx

from . import auth, mcp_server


class MCPClient:
    def __init__(
        self,
        token: str,
        *,
        base_url: str | None = None,
        db_path: Any = None,
        timeout: float = 20.0,
    ):
        self.token = token
        self.base_url = base_url.rstrip("/") if base_url else None
        self.db_path = db_path
        self.timeout = timeout
        self.trace: list[dict[str, Any]] = []
        self._req_id = 0

    def _next_id(self) -> int:
        self._req_id += 1
        return self._req_id

    def call_tool(self, name: str, arguments: dict[str, Any] | None = None) -> dict[str, Any]:
        args = dict(arguments or {})
        if self.base_url:
            t0 = time.perf_counter()
            payload = {
                "jsonrpc": "2.0",
                "id": self._next_id(),
                "method": "tools/call",
                "params": {"name": name, "arguments": args},
            }
            resp = httpx.post(
                f"{self.base_url}/mcp/",
                json=payload,
                headers={
                    "Authorization": f"Bearer {self.token}",
                    "Accept": "application/json, text/event-stream",
                    "Content-Type": "application/json",
                },
                timeout=self.timeout,
            )
            latency_ms = round((time.perf_counter() - t0) * 1000.0, 2)
            body = resp.json()
            rpc_res = body.get("result") or {}
            is_error = bool(rpc_res.get("isError", False)) or ("error" in body)
            structured = rpc_res.get("structuredContent")
            if structured is None:
                content = rpc_res.get("content") or []
                if content and isinstance(content[0], dict) and content[0].get("type") == "text":
                    raw_txt = content[0]["text"]
                    json_part = raw_txt[raw_txt.find("{"):] if "{" in raw_txt else raw_txt
                    try:
                        structured = json.loads(json_part)
                    except json.JSONDecodeError:
                        structured = {"text": raw_txt}
                elif "error" in body:
                    structured = body["error"]
                else:
                    structured = {}
            entry = {
                "tool": name,
                "arguments": args,
                "is_error": is_error,
                "result": structured,
                "latency_ms": latency_ms,
            }
            self.trace.append(entry)
            return entry

        # In-process call directly through the Official FastMCP registered tool + auth check
        user = auth.get_user_by_token(self.token, db_path=self.db_path)
        if not user:
            entry = {
                "tool": name,
                "arguments": args,
                "is_error": True,
                "result": {"error": "Unauthorized bearer token.", "code": "UNAUTHORIZED"},
                "latency_ms": 0.0,
            }
            self.trace.append(entry)
            return entry

        entry = mcp_server.call_tool_direct(user, name, args, db_path=self.db_path)
        self.trace.append(entry)
        return entry
