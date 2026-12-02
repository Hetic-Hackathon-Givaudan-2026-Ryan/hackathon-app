"""Appel d'un LLM par une API compatible OpenAI (/chat/completions).

Sert pour OpenRouter, Groq, Mistral, Gemini… : seules l'URL, la clé et le nom du
modèle changent, dans .env. Le reste du service (prompt, filtre, nouvel essai)
est le même qu'avec Ollama.
"""

import json
import re

import httpx

# Façons de demander du JSON, de la plus stricte à la plus libre. Tous les
# modèles n'acceptent pas un schéma imposé : sur un refus (400), on passe à la
# suivante et on la garde pour les appels d'après.
JSON_MODES = ("schema", "object", "none")


class LlmError(Exception):
    """Échec de l'appel, avec un message lisible par le commercial."""

    def __init__(self, status: int, detail: str):
        super().__init__(detail)
        self.status = status  # code HTTP que le service renvoie à l'API
        self.detail = detail


class Client:
    def __init__(self, base_url: str, api_key: str, model: str, json_mode: str = "schema"):
        self.base_url = base_url.rstrip("/")
        self.api_key = api_key
        self.model = model
        self.json_mode = json_mode if json_mode in JSON_MODES else "schema"

    def _headers(self) -> dict:
        return {"Content-Type": "application/json", "Authorization": f"Bearer {self.api_key}"}

    def check(self) -> str:
        """Vérifie la clé et le modèle au démarrage. Renvoie un message ; lève LlmError si c'est bloquant."""
        if not self.api_key:
            raise LlmError(503, "Clé du fournisseur LLM absente (LLM_API_KEY dans .env)")
        try:
            r = httpx.get(f"{self.base_url}/models", headers=self._headers(), timeout=10)
        except httpx.HTTPError as e:
            raise LlmError(504, f"Fournisseur LLM injoignable ({type(e).__name__})") from e
        if r.status_code in (401, 403):
            raise LlmError(503, "Clé refusée par le fournisseur LLM (LLM_API_KEY)")
        if r.status_code != 200:
            return f"Modèle {self.model} (liste des modèles indisponible, {r.status_code})"
        try:
            ids = {m.get("id") for m in r.json().get("data", [])}
        except ValueError:
            ids = set()
        if ids and self.model not in ids:
            raise LlmError(503, f"Modèle {self.model} inconnu chez le fournisseur (LLM_MODEL)")
        return f"Modèle {self.model} prêt"

    def _body(self, messages: list[dict], schema: dict | None, temperature: float, mode: str) -> dict:
        body: dict = {"model": self.model, "messages": messages, "temperature": temperature}
        if schema is None or mode == "none":
            return body
        if mode == "schema":
            body["response_format"] = {
                "type": "json_schema",
                "json_schema": {"name": "reponse", "strict": False, "schema": schema},
            }
        else:
            body["response_format"] = {"type": "json_object"}
        return body

    def chat(self, messages: list[dict], schema: dict | None, temperature: float, timeout: float) -> str:
        """Texte de la réponse. Avec un schéma, essaie les modes JSON jusqu'à en trouver un accepté."""
        modes = JSON_MODES[JSON_MODES.index(self.json_mode) :] if schema is not None else ("none",)
        for mode in modes:
            try:
                r = httpx.post(
                    f"{self.base_url}/chat/completions",
                    headers=self._headers(),
                    json=self._body(messages, schema, temperature, mode),
                    timeout=timeout,
                )
            except httpx.TimeoutException as e:
                raise LlmError(504, "Le fournisseur LLM n'a pas répondu à temps") from e
            except httpx.HTTPError as e:
                raise LlmError(504, f"Fournisseur LLM injoignable ({type(e).__name__})") from e
            if r.status_code == 400 and mode != modes[-1]:
                print(f"LLM : mode JSON « {mode} » refusé ({_error_text(r)}), essai suivant", flush=True)
                self.json_mode = JSON_MODES[JSON_MODES.index(mode) + 1]
                continue
            if r.status_code in (401, 403):
                raise LlmError(503, "Clé refusée par le fournisseur LLM (LLM_API_KEY)")
            if r.status_code == 402:
                raise LlmError(503, "Crédit épuisé chez le fournisseur LLM")
            if r.status_code == 429:
                raise LlmError(503, "Quota gratuit du fournisseur LLM atteint, réessayer plus tard")
            if r.status_code >= 400:
                raise LlmError(504, f"Fournisseur LLM : {r.status_code} {_error_text(r)}")
            try:
                data = r.json()
            except ValueError:
                return ""
            # Certains fournisseurs renvoient l'erreur dans un 200
            if data.get("error"):
                raise LlmError(504, f"Fournisseur LLM : {_error_text(r)}")
            choices = data.get("choices") or [{}]
            return (choices[0].get("message") or {}).get("content") or ""
        return ""


def _error_text(r: httpx.Response) -> str:
    try:
        err = r.json().get("error")
        if isinstance(err, dict):
            return str(err.get("message", err))[:200]
        if err:
            return str(err)[:200]
    except ValueError:
        pass
    return r.text[:200]


def parse_json(text: str) -> dict:
    """Le JSON de la réponse, même entouré d'un bloc de code ou de texte ; {} s'il est illisible."""
    text = text.strip()
    fence = re.search(r"```(?:json)?\s*(\{.*\})\s*```", text, re.S)
    if fence:
        text = fence.group(1)
    elif not text.startswith("{") and "{" in text:
        text = text[text.index("{") : text.rindex("}") + 1]
    try:
        out = json.loads(text)
    except ValueError:
        return {}
    return out if isinstance(out, dict) else {}
