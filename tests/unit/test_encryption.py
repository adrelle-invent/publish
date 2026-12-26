import secrets

import pytest
from cryptography.fernet import InvalidToken

from publish.core.encryption import CredentialVault


def test_binding_and_key_rotation() -> None:
    first, second = secrets.token_hex(32), secrets.token_hex(32)
    vault = CredentialVault(first)
    sealed = vault.seal("workspace/page", "secret-token")
    assert "secret-token" not in sealed
    rotating = CredentialVault(second + "," + first)
    assert rotating.open("workspace/page", sealed) == "secret-token"
    with pytest.raises(InvalidToken):
        vault.open("other/page", sealed)
    with pytest.raises(InvalidToken):
        vault.open("workspace/page", rotating.seal("workspace/page", "new"))
    with pytest.raises(ValueError):
        CredentialVault("not-a-key")
