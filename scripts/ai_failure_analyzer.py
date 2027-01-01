
#!/usr/bin/env python3

import argparse
import json
import os
import re
import sys
import time
import urllib.request
import urllib.error
from pathlib import Path


MODEL = os.getenv("GEMINI_MODEL", "gemini-3.8-flash")

API_URL = (
    f"https://generativelanguage.googleapis.com/v1beta/"
    f"models/{MODEL}:generateContent"
)


def sanitize_logs(logs):

    patterns = [
        (r"(?i)(authorization:\s*bearer\s+)[^\s]+", r"\1[REDACTED]"),
        (r"(?i)(api[_-]?key\s*[=:]\s*)[^\s]+", r"\1[REDACTED]"),
        (r"(?i)(password\s*[=:]\s*)[^\s]+", r"\1[REDACTED]"),
        (r"(?i)(secret\s*[=:]\s*)[^\s]+", r"\1[REDACTED]"),
        (r"\bAKIA[0-9A-Z]{16}\b", "[REDACTED_AWS_KEY]"),
        (r"mongodb(\+srv)?://[^:\s]+:[^@\s]+@", "mongodb://[REDACTED]@"),
    ]

    for pattern, replacement in patterns:
        logs = re.sub(pattern, replacement, logs)

    return logs[-30000:]


def analyze(logs, build_number, job_name):

    api_key = os.getenv("GEMINI_API_KEY")

    if not api_key:
        raise RuntimeError("GEMINI_API_KEY is not configured")

    prompt = f"""
Analyze this failed Jenkins pipeline.

Job: {job_name}
Build: {build_number}

Provide a Markdown report containing:

1. Failure summary
2. Failed stage (if identifiable)
3. Relevant log evidence
4. Most likely root cause
5. Recommended troubleshooting steps
6. Severity: Low, Medium, High or Critical
7. Confidence: Low, Medium or High

Do not invent facts.
Distinguish confirmed evidence from hypotheses.
Do not execute commands or recommend automatic deployment changes.

JENKINS LOGS:
{logs}
"""

    payload = {
        "contents": [
            {
                "parts": [
                    {"text": prompt}
                ]
            }
        ],
        "generationConfig": {
            "temperature": 0.2,
            "maxOutputTokens": 2048
        }
    }

    data = json.dumps(payload).encode("utf-8")

    request = urllib.request.Request(
        API_URL,
        data=data,
        headers={
            "x-goog-api-key": api_key,
            "Content-Type": "application/json"
        },
        method="POST"
    )

    response = None

    # Retry temporary API and network failures.
    for attempt in range(3):

        try:

            print(
                f"Sending Gemini request: attempt {attempt + 1}/3"
            )

            with urllib.request.urlopen(
                request,
                timeout=180
            ) as result:

                response = json.loads(
                    result.read().decode("utf-8")
                )

            break

        except urllib.error.HTTPError as error:

            error_body = error.read().decode(
                "utf-8",
                errors="replace"
            )

            try:
                details = json.loads(
                    error_body
                ).get("error", {}).get("message", "")

            except (ValueError, AttributeError):
                details = ""

            retryable_codes = (
                429, 500, 502, 503, 504
            )

            if error.code not in retryable_codes or attempt == 2:

                raise RuntimeError(
                    f"Gemini API HTTP {error.code}: "
                    f"{details or 'Request failed'}"
                ) from None

            wait_seconds = 10 * (2 ** attempt)

            print(
                f"Gemini HTTP {error.code}. "
                f"Retrying in {wait_seconds} seconds..."
            )

            time.sleep(wait_seconds)

        except (TimeoutError, urllib.error.URLError) as error:

            if attempt == 2:

                raise RuntimeError(
                    f"Gemini network request failed: {error}"
                ) from None

            wait_seconds = 10 * (2 ** attempt)

            print(
                f"Gemini network timeout/error: {error}. "
                f"Retrying in {wait_seconds} seconds..."
            )

            time.sleep(wait_seconds)

    if response is None:

        raise RuntimeError(
            "Gemini did not return a response"
        )

    candidates = response.get("candidates", [])

    if not candidates:

        raise RuntimeError(
            "Gemini returned no response candidates"
        )

    parts = candidates[0].get(
        "content", {}
    ).get("parts", [])

    report = "\n".join(
        part.get("text", "")
        for part in parts
    ).strip()

    if not report:

        raise RuntimeError(
            "Gemini returned no report text"
        )

    return report


def main():

    parser = argparse.ArgumentParser()

    parser.add_argument(
        "--log",
        required=True
    )

    parser.add_argument(
        "--build",
        default="unknown"
    )

    parser.add_argument(
        "--job",
        default="Flipkart-CI"
    )

    args = parser.parse_args()

    log_path = Path(args.log)

    output_path = Path(
        "reports/ai-analysis.md"
    )

    output_path.parent.mkdir(
        parents=True,
        exist_ok=True
    )

    if not log_path.is_file():

        raise RuntimeError(
            f"Jenkins log file not found: {log_path}"
        )

    logs = sanitize_logs(
        log_path.read_text(errors="replace")
    )

    report = analyze(
        logs,
        args.build,
        args.job
    )

    content = f"""# Flipkart AI DevOps Failure Analysis

- Job: {args.job}
- Build: {args.build}
- Model: {MODEL}

{report}
"""

    output_path.write_text(
        content,
        encoding="utf-8"
    )

    print(
        f"AI report created: {output_path}"
    )


if __name__ == "__main__":

    try:

        main()

    except (
        RuntimeError,
        urllib.error.URLError,
        OSError,
        ValueError
    ) as error:

        print(
            f"AI analysis failed: {error}",
            file=sys.stderr
        )

        sys.exit(1)
