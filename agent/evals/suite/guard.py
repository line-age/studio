"""The eval suite's offline guard: nothing in a free run leaves this machine.

The launcher holds it around the whole run, and passes this module to pytest as a plugin
so that every process pytest starts (`-n` workers) holds it too. A refused host is
written to the file the launcher names, which is how a worker's refusal fails the run.
"""

import ipaddress
import os
import socket
from pathlib import Path

# Set by the launcher: the file every process appends the hosts it refused to.
REFUSED = "STUDIO_EVALS_REFUSED"
_real = (socket.socket.connect, socket.socket.connect_ex, socket.getaddrinfo)


def _refuse(host: object) -> str:
    name = host.decode() if isinstance(host, bytes) else str(host)
    with Path(os.environ[REFUSED]).open("a") as file:
        file.write(name + "\n")
    return f"Refused connection to {name}: a free eval run is offline."


def _connect(sock: socket.socket, address: object) -> None:
    if sock.family == socket.AF_UNIX:
        return _real[0](sock, address)  # pyright: ignore[reportArgumentType] - passed through
    raise ConnectionRefusedError(_refuse(address[0] if isinstance(address, tuple) else address))


def _connect_ex(sock: socket.socket, address: object) -> int:
    if sock.family == socket.AF_UNIX:
        return _real[1](sock, address)  # pyright: ignore[reportArgumentType] - passed through
    raise ConnectionRefusedError(_refuse(address[0] if isinstance(address, tuple) else address))


def _is_address(host: object) -> bool:
    try:
        ipaddress.ip_address(host.decode() if isinstance(host, bytes) else str(host))
    except ValueError:
        return False
    return True


def _getaddrinfo(host: object, *args: object, **kwargs: object) -> list:
    """Looking a name up asks a name server, so only an address or this machine passes."""
    if host is None or host in ("localhost", b"localhost") or _is_address(host):
        return _real[2](host, *args, **kwargs)  # pyright: ignore[reportArgumentType, reportCallIssue] - passed through
    raise socket.gaierror(_refuse(host))


def install() -> None:
    """Hold the guard for the rest of this process. Clients that open sockets outside
    Python's socket module (gRPC's C core) are not covered."""
    socket.socket.connect = _connect
    socket.socket.connect_ex = _connect_ex
    socket.getaddrinfo = _getaddrinfo


def refused() -> list[str]:
    """The hosts refused so far, by any process of the run."""
    path = Path(os.environ[REFUSED])
    return sorted(set(path.read_text().split())) if path.exists() else []


def pytest_configure() -> None:
    install()
