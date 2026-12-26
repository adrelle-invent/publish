"""Keep the first key active for writes and older keys available for reads."""

import base64
import json

from cryptography.fernet import Fernet, InvalidToken, MultiFernet


class CredentialVault:
    def __init__(self, keys: str):
        try:
            self.cipher = MultiFernet(
                [
                    Fernet(base64.urlsafe_b64encode(bytes.fromhex(key.strip())))
                    for key in keys.split(",")
                ]
            )
        except ValueError:
            raise ValueError(
                "Each social credential key must be 32 bytes in hex"
            ) from None

    def seal(self, context: str, secret: str) -> str:
        return self.cipher.encrypt(json.dumps([context, secret]).encode()).decode()

    def open(self, context: str, encrypted: str) -> str:
        bound, secret = json.loads(self.cipher.decrypt(encrypted.encode()))
        if context != bound:
            raise InvalidToken
        return secret
