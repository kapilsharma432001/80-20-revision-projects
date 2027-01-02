"""Generate a new attempt with selected function bodies removed. No dependencies needed."""

import argparse
import ast
from pathlib import Path
from shutil import copyfile

ROOT = Path(__file__).resolve().parent

# Each list gives the recommended implementation order within one exercise.
DRILLS = {
    "logout": {
        "auth.py": [
            "current_version",
            "validate_login",
            "revoke_access",
            "verified_claims",
            "logout_device",
            "logout_all",
        ],
        "main.py": ["revoke", "logout_all"],
    },
    "session": {
        "auth.py": ["check_password", "start_session", "current_user", "clear_cookies"],
        "main.py": ["login_session", "admin", "can_delete", "delete_issue"],
    },
    "jwt": {
        "auth.py": ["access_token", "verified_claims", "issue_pair", "rotate"],
        "main.py": ["login_token", "refresh"],
    },
    "google": {"google_login.py": ["login", "callback"]},
}


def starter(source, names):
    """Leave function signatures, decorators, docstrings and surrounding code intact."""
    lines = source.splitlines(keepends=True)
    functions = {
        node.name: node
        for node in ast.parse(source).body
        if isinstance(node, (ast.FunctionDef, ast.AsyncFunctionDef))
    }
    # Edit from the bottom so the original line numbers stay valid.
    for node in sorted((functions[name] for name in names), key=lambda f: f.lineno, reverse=True):
        first = node.body[0].lineno - 1
        if ast.get_docstring(node):
            first = node.body[0].end_lineno
        lines[first : node.end_lineno] = [f'    raise NotImplementedError("TODO: {node.name}")\n']
    result = "".join(lines)
    ast.parse(result)
    return result


def new_attempt(mode):
    tasks = {}
    for title, drill in DRILLS.items():
        if mode in (title, "full"):
            for filename, names in drill.items():
                tasks.setdefault(filename, [])
                for name in names:
                    if name not in tasks[filename]:
                        tasks[filename].append(name)

    # Never reset an old attempt. Use the next available folder name instead.
    attempts = ROOT / "attempts"
    attempts.mkdir(exist_ok=True)
    number = 1
    while (attempts / f"{mode}-{number:02d}").exists():
        number += 1
    target = attempts / f"{mode}-{number:02d}"
    target.mkdir()
    for filename in ("main.py", "auth.py", "google_login.py"):
        source = (ROOT / filename).read_text(encoding="utf-8")
        code = starter(source, tasks.get(filename, []))
        (target / filename).write_text(code, encoding="utf-8")
    for filename in ("lab.html", "test_auth.py", "pytest.ini", "requirements.txt"):
        copyfile(ROOT / filename, target / filename)

    checklist = [f"# {mode.title()} practice", "", "Replace each TODO with working code.", ""]
    for filename, names in tasks.items():
        checklist.extend(f"- [ ] `{filename}` → `{name}`" for name in names)
    checklist.extend(
        [
            "",
            "Run `python -m pytest -q -x` here, then run the full suite.",
            "See the [reference README](../../README.md) for the algorithms.",
        ]
    )
    (target / "TASKS.md").write_text("\n".join(checklist) + "\n", encoding="utf-8")
    print(f"Created {target.relative_to(ROOT)}. Open TASKS.md and fill in the TODOs.")
    print(f"cd {target.relative_to(ROOT)}")
    print("python -m pytest -q -x")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("mode", choices=[*DRILLS, "full"], nargs="?", default="logout")
    new_attempt(parser.parse_args().mode)
