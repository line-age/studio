"""The one name for JSON the Agent reads and writes as it is.

store's answers, cite's results, the thread's own state and a model's tool calls are
JSON objects. Each is checked where it comes in (a pydantic model, or `as_object` and
`objects_in` in clients/store_client.py) and read by key after that, so its values are
`Any` on purpose: what a key holds is the code's to check, not the type's to promise.
"""

from typing import Any

# A JSON object, its values as read. A plain alias: the contract's JSON schemas stay as
# they are.
Json = dict[str, Any]
