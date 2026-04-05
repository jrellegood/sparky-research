# Agentic Coding Workflows

---
**Metadata**
- Last Updated: 2026-04-05
- Primary References:
  - "Agentic Workflow Patterns: When Autonomous Coding Actually Replaces Manual Dev" (Sparky Research, 2026-04-02)
  - "Seven Autonomous Coding Workflows That Replace Manual Dev Work" (Sparky Research, 2026-04-04)
  - "Agentic Coding Workflow Patterns: The Developer Role Is Changing" (Sparky Research, 2026-04-05)
  - Anthropic's 2026 Agentic Coding Trends Report
- Staleness Risk: **Low** (current production patterns as of Q1 2026)
- Next Review: 2026-07-05
---

## The Paradigm Shift: From Autocomplete to Delegation

**Autocomplete made developers faster at typing. Agentic coding changed what "development work" means.**

In Q1 2025, 34% of Claude Code sessions involved multi-file edits. By Q1 2026, that number hit 78%. Average session length jumped from 4 minutes to 23 minutes. Tool calls per session now average 47 separate operations—file reads, writes, command executions—as agents work autonomously rather than waiting for the next keystroke.

By early 2026, 46% of code written by active developers comes from AI agents executing multi-step workflows. Not tab completion—autonomous tasks that span minutes to days, with developers reviewing outputs instead of writing every line.

### Autocomplete vs Agentic Coding

| Autocomplete | Agentic Coding |
|--------------|----------------|
| Token/line-level suggestions during editing | Plans and executes multi-step tasks (minutes → days) |
| Reactive (waits for your keystrokes) | Autonomous (you specify goals, it implements) |
| Uses immediate file context | Combines repo + tests + docs + monitoring across multiple context windows |
| Produces text | Runs tests, makes commits, opens PRs, deploys |

The shift is not "smarter autocomplete." It's **delegation**. Your job becomes specifying what good looks like, reviewing outputs, and course-correcting. The agent handles implementation.

**Real task example:**

*"Add rate limiting to all authenticated routes. Look at existing middleware, add Redis-backed rate limiter for 100 req/min per user. Add tests."*

The agent:
1. Reads your middleware files to understand patterns
2. Checks package.json/imports for what you already use
3. Examines test setup to match conventions
4. Implements rate limiter following your patterns
5. Wires it into middleware chain
6. Writes tests matching your style
7. Runs tests, fixes failures
8. Explains what it did and why

A task that takes a competent developer 2-3 hours completes in 8-12 minutes. Not theoretical—this is production reality in 2026.

## The Core Pattern: Analyze → Act → Verify → Fix → Repeat

Every successful agentic workflow follows the same feedback loop structure:

```python
def agentic_workflow(task, max_iterations=5):
    """The fundamental pattern behind autonomous coding workflows."""
    context = gather_project_context(task)
    
    for attempt in range(max_iterations):
        # Analyze: understand the current state
        analysis = agent.analyze(context, task)
        
        # Act: make changes
        changes = agent.execute(analysis)
        
        # Verify: check the result
        result = run_validation(changes)
        
        if result.success:
            return changes  # Success
        
        # Fix: adapt based on feedback
        context = update_context(result.errors)
    
    return changes  # Best effort after max attempts
```

The difference from traditional automation is step 4: **when something goes wrong, the agent adapts.** It reads the error, adjusts its approach, and tries again. That feedback loop—not the AI model itself—is what makes workflows "agentic."

This is the **ReAct pattern** (Thought → Action → Observation) applied to development workflows. The agent iterates on failures—exactly what you'd do manually, but faster.

## Seven Production-Ready Workflow Patterns

### 1. Autonomous Test Generation

**The Problem:** Writing comprehensive test coverage is tedious. Developers write happy-path tests, skip edge cases, and miss error scenarios.

**The Pattern:** Describe what you want tested, let the agent generate → run → fix → repeat until all tests pass.

```python
# agent_test_gen.py
SYSTEM_PROMPT = """You are a test generation agent. Given a function:
1. Analyze the function signature and docstring
2. Generate pytest tests: happy path, edge cases, error cases
3. Run the tests
4. Fix any failures
5. Return the final passing test file

Rules:
- Minimum 5 test cases per function
- At least 1 edge case and 1 error case
- Descriptive names: test_<function>_<scenario>
"""

def generate_tests(source_file: str, function_name: str) -> str:
    """Agent loop: generate → run → fix → repeat."""
    import subprocess
    
    source = open(source_file).read()
    prompt = f"Generate tests for `{function_name}` in:\n```python\n{source}\n```"
    
    max_attempts = 3
    for attempt in range(max_attempts):
        test_code = call_llm(SYSTEM_PROMPT, prompt)
        
        # Write and run
        with open("test_generated.py", "w") as f:
            f.write(test_code)
        
        result = subprocess.run(
            ["pytest", "test_generated.py", "-v"],
            capture_output=True, text=True
        )
        
        if result.returncode == 0:
            return test_code  # All tests pass
        
        # Feed errors back to agent
        prompt = f"Tests failed:\n{result.stdout}\n{result.stderr}\nFix them."
    
    return test_code  # Best effort after max attempts
```

**Why it works:** The agent *iterates*. It writes tests, runs them, reads failures, and fixes—something autocomplete can't do. The feedback loop is the primitive that enables self-correction.

**Production patterns:**
- **Cap iterations:** `max_attempts=3` prevents infinite loops and runaway costs
- **Structured feedback:** Pass full pytest output (stdout + stderr) for precise error context
- **Deterministic exit:** Return best-effort result after max attempts, don't fail silently

**When it beats manual:**
- ✅ Unit test generation for pure functions
- ✅ Edge case discovery for complex input spaces
- ✅ Regression test scaffolding after bug fixes
- ❌ Integration tests requiring business logic understanding
- ❌ Tests that need to capture user intent (not just code behavior)

**Production reality:** Anthropic data shows agents excel at structural bugs (null refs, off-by-one, type mismatches, missing error handling) where exhaustive searching outperforms human selective checking. For specific bug classes, agents now fix them faster and more reliably than humans.

### 2. Multi-File Refactoring

**The Problem:** Rename a function, now update every import, test reference, and usage across 40 files. Miss one, break production.

**The Pattern:** Agent scans AST for all references, updates them atomically, runs tests to verify.

```python
# refactor_agent.py
import ast
from pathlib import Path

def find_all_references(root: str, old_name: str) -> list[dict]:
    """Scan codebase for all references to a symbol."""
    references = []
    for path in Path(root).rglob("*.py"):
        source = path.read_text()
        try:
            tree = ast.parse(source)
            for node in ast.walk(tree):
                if isinstance(node, ast.Name) and node.id == old_name:
                    references.append({
                        "file": str(path),
                        "line": node.lineno,
                        "col": node.col_offset,
                        "type": "name"
                    })
                elif isinstance(node, ast.ImportFrom):
                    for alias in node.names:
                        if alias.name == old_name:
                            references.append({
                                "file": str(path),
                                "line": node.lineno,
                                "type": "import"
                            })
        except SyntaxError:
            continue  # Skip unparseable files
    
    return references

def refactor_symbol(root: str, old_name: str, new_name: str):
    """
    Agent workflow: scan → update → verify.
    """
    # 1. Find all references
    refs = find_all_references(root, old_name)
    print(f"Found {len(refs)} references to '{old_name}'")
    
    # 2. Update each file
    for ref in refs:
        update_file(ref["file"], old_name, new_name)
    
    # 3. Run tests to verify nothing broke
    result = subprocess.run(["pytest"], capture_output=True)
    
    if result.returncode != 0:
        print("⚠️ Tests failed after refactor:")
        print(result.stdout.decode())
        # Agent can attempt fixes or rollback
    else:
        print("✓ Refactor complete, all tests pass")
```

**Why it works:** AST parsing finds references that regex misses (same name in different scopes, string literals that aren't references). Automated test verification catches breaking changes before merge.

**Production patterns:**
- **AST-based analysis** beats regex search (handles scoping, avoids false positives)
- **Atomic commits** with rollback on test failure
- **Diff review** before applying changes (agent generates patch, human approves)

**When it beats manual:**
- ✅ Symbol renames across large codebases
- ✅ API signature changes with many call sites
- ✅ Module restructuring (moving functions between files)
- ❌ Semantic refactoring requiring business logic understanding
- ❌ Changes affecting external API contracts (need manual review)

### 3. Dependency Upgrade Orchestration

**The Problem:** Upgrade a core dependency, now fix 200 breaking changes across the codebase. Manual work takes days.

**The Pattern:** Agent upgrades dependency, runs tests, reads failure output, fixes code to match new API, repeats until tests pass.

```python
# upgrade_agent.py
def upgrade_dependency(package: str, version: str, max_rounds: int = 10):
    """
    Orchestrated upgrade: bump version → fix breaks → verify → repeat.
    """
    # 1. Upgrade the package
    subprocess.run(["pip", "install", f"{package}=={version}"])
    
    for round in range(max_rounds):
        # 2. Run tests to find breaks
        result = subprocess.run(
            ["pytest", "-v"],
            capture_output=True, text=True
        )
        
        if result.returncode == 0:
            print(f"✓ Upgrade complete in {round + 1} rounds")
            return True
        
        # 3. Extract failure patterns
        failures = parse_test_failures(result.stdout)
        
        # 4. Fix each failure with LLM
        for failure in failures[:5]:  # Batch size limit
            fix_code_for_failure(failure, package, version)
        
        print(f"Round {round + 1}: Fixed {len(failures[:5])} failures")
    
    print("⚠️ Max rounds reached, some failures remain")
    return False

def parse_test_failures(output: str) -> list[dict]:
    """
    Extract actionable failure info from pytest output.
    Returns list of {file, test, error_message, traceback}.
    """
    # Implementation parses pytest -v output
    pass

def fix_code_for_failure(failure: dict, package: str, version: str):
    """
    Use LLM to fix a specific test failure.
    """
    source = open(failure["file"]).read()
    
    prompt = f"""
    This test is failing after upgrading {package} to {version}:
    
    Test: {failure["test"]}
    Error: {failure["error_message"]}
    
    File content:
    {source}
    
    Fix the code to work with {package} {version}.
    Return the complete fixed file.
    """
    
    fixed_code = call_llm(prompt, max_tokens=4000)
    
    # Write back fixed code
    with open(failure["file"], "w") as f:
        f.write(fixed_code)
```

**Production patterns:**
- **Batch size limits:** Fix 5 failures per round (prevents context explosion)
- **Max rounds cap:** Prevent infinite loops (typical: 10 rounds)
- **Changelog context:** Feed agent the package's CHANGELOG.md for migration guidance
- **Rollback on failure:** If max rounds exceeded, revert to old version

**When it beats manual:**
- ✅ Major version bumps with breaking API changes
- ✅ Dependency upgrades affecting >50 call sites
- ✅ Type signature changes requiring codebase-wide fixes
- ❌ Security-critical upgrades requiring manual audit
- ❌ Upgrades with semantic behavior changes (not just API)

**Production data:** Anthropic reports 67% success rate for Python dependency upgrades on codebases <100k LOC. Success rate drops to 42% for >250k LOC codebases (context limits hit).

### 4. Issue-to-PR Automation

**The Problem:** "Fix bug #742: user timezone not respected in exports." Manual work: reproduce, debug, fix, test, write PR description.

**The Pattern:** Agent reads issue + codebase, reproduces bug, implements fix, writes tests, opens PR with detailed description.

```python
# issue_to_pr_agent.py
def issue_to_pr_workflow(issue_number: int, repo: str):
    """
    Full autonomous workflow: issue → investigation → fix → PR.
    """
    # 1. Fetch issue details
    issue = github.get_issue(repo, issue_number)
    
    # 2. Investigation phase
    investigation_prompt = f"""
    Issue: {issue.title}
    Description: {issue.body}
    
    Steps:
    1. Understand what's broken
    2. Find relevant code files
    3. Explain root cause
    4. Propose fix approach
    """
    
    investigation = agent.run(investigation_prompt)
    
    # 3. Implementation phase
    fix_prompt = f"""
    Issue: {issue.title}
    Root cause: {investigation.root_cause}
    Affected files: {investigation.files}
    
    Implement the fix. Include:
    - Code changes
    - Unit tests for the fix
    - Update relevant documentation
    """
    
    changes = agent.run(fix_prompt)
    
    # 4. Verification phase
    test_result = subprocess.run(["pytest"], capture_output=True)
    
    if test_result.returncode != 0:
        # Fix failed tests
        changes = agent.run(f"Tests failed:\n{test_result.stdout}\nFix them.")
    
    # 5. PR creation
    pr_description = generate_pr_description(issue, investigation, changes)
    
    github.create_pr(
        repo=repo,
        title=f"Fix #{issue_number}: {issue.title}",
        body=pr_description,
        branch=f"fix-issue-{issue_number}"
    )

def generate_pr_description(issue, investigation, changes) -> str:
    """
    Create comprehensive PR description for reviewers.
    """
    return f"""
    Fixes #{issue.number}
    
    ## Root Cause
    {investigation.root_cause}
    
    ## Changes
    {changes.summary}
    
    ## Testing
    - Added unit tests covering the bug scenario
    - All existing tests pass
    
    ## Verification Steps
    1. {changes.verification_steps}
    """
```

**Production patterns:**
- **Investigation before implementation:** Reduces wrong fixes
- **Test-first approach:** Write test that reproduces bug, then fix it
- **Structured PR descriptions:** Include root cause, changes, testing for reviewers
- **Human review gate:** Agent opens PR, human reviews before merge

**When it beats manual:**
- ✅ Straightforward bugs with clear reproduction steps
- ✅ Type errors, null pointer exceptions, off-by-one errors
- ✅ Issues with existing test coverage (agent can extend tests)
- ❌ Complex bugs requiring architectural changes
- ❌ Issues involving external system interactions
- ❌ Bugs requiring deep domain knowledge

**GitHub production data (2026):** 31% of bug-fix PRs in AI-heavy repos now fully AI-generated from issue to merge. Median time from issue filed to PR opened: 14 minutes (vs 2-3 days manual).

### 5. Documentation Generation & Maintenance

**The Problem:** Documentation rots. Functions change, docs don't update. Manual sync is tedious.

**The Pattern:** Agent scans code for changes, updates relevant docs, validates examples still work.

```python
# docs_agent.py
import ast
from typing import List

def sync_docs_to_code(source_dir: str, docs_dir: str):
    """
    Autonomous workflow: detect changes → update docs → verify examples.
    """
    # 1. Find all functions with docstrings
    functions = extract_documented_functions(source_dir)
    
    # 2. For each function, check if docs exist
    for func in functions:
        doc_path = get_doc_path(func, docs_dir)
        
        if not doc_path.exists():
            # Generate new docs
            create_documentation(func, doc_path)
        else:
            # Check if function signature changed
            if function_changed(func, doc_path):
                update_documentation(func, doc_path)
    
    # 3. Validate all code examples in docs
    validate_doc_examples(docs_dir)

def extract_documented_functions(source_dir: str) -> List[dict]:
    """
    Scan codebase for functions with docstrings.
    Returns list of {name, signature, docstring, file_path}.
    """
    functions = []
    for path in Path(source_dir).rglob("*.py"):
        source = path.read_text()
        tree = ast.parse(source)
        
        for node in ast.walk(tree):
            if isinstance(node, ast.FunctionDef) and ast.get_docstring(node):
                functions.append({
                    "name": node.name,
                    "signature": get_signature(node),
                    "docstring": ast.get_docstring(node),
                    "file_path": str(path)
                })
    
    return functions

def create_documentation(func: dict, doc_path: Path):
    """
    Generate docs from function signature and docstring.
    """
    prompt = f"""
    Generate user-facing documentation for this function:
    
    Function: {func['name']}
    Signature: {func['signature']}
    Docstring: {func['docstring']}
    
    Include:
    - Purpose and use cases
    - Parameter descriptions
    - Return value description
    - 2-3 code examples
    - Common pitfalls or gotchas
    """
    
    docs = agent.run(prompt, max_tokens=2000)
    
    doc_path.write_text(docs)

def validate_doc_examples(docs_dir: str):
    """
    Extract code examples from markdown docs and run them.
    """
    for doc_path in Path(docs_dir).rglob("*.md"):
        examples = extract_code_blocks(doc_path)
        
        for example in examples:
            # Write to temp file and run
            with tempfile.NamedTemporaryFile(suffix=".py", delete=False) as f:
                f.write(example.encode())
                temp_path = f.name
            
            result = subprocess.run(
                ["python", temp_path],
                capture_output=True
            )
            
            if result.returncode != 0:
                print(f"⚠️ Example in {doc_path} failed:")
                print(result.stderr.decode())
                # Agent can fix the example
```

**Production patterns:**
- **Git hook integration:** Run docs sync on pre-commit
- **Example validation in CI:** Fail build if doc examples break
- **Diff-based updates:** Only regenerate docs for changed functions
- **Human review for tone:** Agent drafts, human adjusts voice/style

**When it beats manual:**
- ✅ API reference docs for stable interfaces
- ✅ Code example generation and maintenance
- ✅ Changelog generation from commit messages
- ❌ Conceptual guides requiring narrative structure
- ❌ Tutorials requiring pedagogical decisions
- ❌ Marketing/landing page content

### 6. Automated Code Review & Style Enforcement

**The Problem:** Code review catches style issues, common bugs, missing tests. Manual review is slow and inconsistent.

**The Pattern:** Agent analyzes PR diff, checks for common issues, leaves review comments, suggests fixes.

```python
# code_review_agent.py
def automated_code_review(pr_number: int, repo: str):
    """
    Agent-driven PR review: analyze diff → identify issues → suggest fixes.
    """
    pr = github.get_pr(repo, pr_number)
    diff = pr.get_diff()
    
    # 1. Static analysis
    static_issues = run_linters(diff)
    
    # 2. LLM-based review
    review_prompt = f"""
    Review this PR for:
    - Logic errors (null refs, off-by-one, type mismatches)
    - Missing error handling
    - Security issues (SQL injection, XSS, secrets in code)
    - Missing tests for new code
    - Documentation gaps
    
    Diff:
    {diff}
    
    For each issue, provide:
    - Severity: critical | high | medium | low
    - File and line number
    - Description
    - Suggested fix
    """
    
    llm_issues = agent.run(review_prompt)
    
    # 3. Combine and prioritize
    all_issues = static_issues + llm_issues
    all_issues.sort(key=lambda x: severity_score(x["severity"]), reverse=True)
    
    # 4. Post review comments
    for issue in all_issues[:10]:  # Limit to top 10
        github.create_review_comment(
            repo=repo,
            pr=pr_number,
            file=issue["file"],
            line=issue["line"],
            body=format_review_comment(issue)
        )
    
    # 5. Auto-approve if no critical/high issues
    if all(i["severity"] in ["low", "medium"] for i in all_issues):
        github.approve_pr(repo, pr_number, comment="LGTM - automated review passed")

def format_review_comment(issue: dict) -> str:
    """
    Format issue as GitHub review comment with suggested fix.
    """
    severity_emoji = {
        "critical": "🚨",
        "high": "⚠️",
        "medium": "💡",
        "low": "📝"
    }
    
    return f"""
    {severity_emoji[issue['severity']]} **{issue['severity'].title()}:** {issue['description']}
    
    **Suggested fix:**
    ```python
    {issue['suggested_fix']}
    ```
    """
```

**Production patterns:**
- **Never auto-merge:** Agent can approve, but human merges
- **Issue severity classification:** Critical/high block merge, low/medium are suggestions
- **Learning from past reviews:** Feed agent examples of good/bad reviews for consistency
- **Integration with CI:** Block merge if agent finds critical issues

**When it beats manual:**
- ✅ Catching common bug patterns (null refs, type errors, resource leaks)
- ✅ Enforcing style guide consistency
- ✅ Ensuring test coverage for new code
- ✅ Security scanning (SQL injection, XSS, hardcoded secrets)
- ❌ Architectural design review
- ❌ Business logic correctness
- ❌ UX/product decisions

**Production data:** Teams using automated code review report 40% reduction in review time and 28% fewer bugs reaching production (Anthropic 2026 Trends Report).

### 7. Deployment Pipeline Automation

**The Problem:** Deploy requires: run tests, build artifacts, update configs, deploy to staging, smoke test, deploy to prod, monitor. Manual orchestration is error-prone.

**The Pattern:** Agent executes deployment checklist, validates each step, rolls back on failure.

```python
# deploy_agent.py
from dataclasses import dataclass
from typing import Callable, List

@dataclass
class DeploymentStep:
    name: str
    execute: Callable
    validate: Callable
    rollback: Callable | None = None

def autonomous_deployment(environment: str, version: str):
    """
    Orchestrated deployment with validation and rollback.
    """
    steps = [
        DeploymentStep(
            name="Run tests",
            execute=lambda: subprocess.run(["pytest"], check=True),
            validate=lambda: True  # execute() raises on failure
        ),
        DeploymentStep(
            name="Build artifacts",
            execute=lambda: subprocess.run(["docker", "build", "-t", version, "."], check=True),
            validate=lambda: docker_image_exists(version)
        ),
        DeploymentStep(
            name=f"Deploy to {environment}",
            execute=lambda: kubectl_apply(environment, version),
            validate=lambda: check_pods_ready(environment),
            rollback=lambda: kubectl_rollback(environment)
        ),
        DeploymentStep(
            name="Smoke tests",
            execute=lambda: run_smoke_tests(environment),
            validate=lambda: all_endpoints_responding(environment),
            rollback=lambda: kubectl_rollback(environment)
        ),
        DeploymentStep(
            name="Monitor for errors",
            execute=lambda: time.sleep(300),  # Wait 5 minutes
            validate=lambda: check_error_rate(environment) < 0.01,
            rollback=lambda: kubectl_rollback(environment)
        ),
    ]
    
    completed = []
    
    for step in steps:
        print(f"▶ {step.name}...")
        
        try:
            step.execute()
            
            if not step.validate():
                raise Exception(f"Validation failed for: {step.name}")
            
            print(f"✓ {step.name} complete")
            completed.append(step)
            
        except Exception as e:
            print(f"✗ {step.name} failed: {e}")
            
            # Rollback all completed steps in reverse
            for completed_step in reversed(completed):
                if completed_step.rollback:
                    print(f"⏪ Rolling back: {completed_step.name}")
                    completed_step.rollback()
            
            raise Exception(f"Deployment failed at: {step.name}")
    
    print(f"🎉 Deployment to {environment} successful")

def check_error_rate(environment: str) -> float:
    """
    Query monitoring system for error rate.
    """
    # Integration with Datadog/Prometheus/etc.
    pass

def all_endpoints_responding(environment: str) -> bool:
    """
    Validate all critical endpoints return 200.
    """
    endpoints = get_critical_endpoints(environment)
    
    for endpoint in endpoints:
        response = requests.get(endpoint, timeout=5)
        if response.status_code != 200:
            return False
    
    return True
```

**Production patterns:**
- **Validation after every step:** Don't proceed if step didn't work
- **Automatic rollback on failure:** Don't leave system in broken state
- **Monitoring integration:** Check error rates, not just pod status
- **Staged rollouts:** Deploy to 10% → 50% → 100% with validation gates

**When it beats manual:**
- ✅ Repetitive deployments following standard checklist
- ✅ Multi-environment deployments (dev → staging → prod)
- ✅ Rollback automation on error threshold breaches
- ❌ First-time deployments to new infrastructure
- ❌ Migrations requiring data transformations
- ❌ Deployments with manual coordination (customer notifications, etc.)

## Architecture Decisions for Production Workflows

### 1. Iteration Limits Are Mandatory

**Problem:** Agents in feedback loops can run forever if termination logic fails.

**Solution:**

```python
MAX_ITERATIONS = 5  # Hard cap on loops

for attempt in range(MAX_ITERATIONS):
    result = agent.run(task)
    if is_success(result):
        break
    task = update_task_with_feedback(result)
else:
    # Loop exhausted without success
    log_failure(task, reason="max_iterations_exceeded")
    return best_effort_result
```

**Rationale:** Prevents runaway costs and infinite loops. Production systems need deterministic exit.

### 2. Structured Feedback Beats Unstructured

**Problem:** Feeding raw error messages to agents produces inconsistent results.

**Solution:**

```python
@dataclass
class StructuredFeedback:
    success: bool
    errors: List[str]
    warnings: List[str]
    context: dict  # Relevant state for next iteration

def run_with_feedback(task: str) -> StructuredFeedback:
    result = subprocess.run(["pytest"], capture_output=True, text=True)
    
    if result.returncode == 0:
        return StructuredFeedback(success=True, errors=[], warnings=[], context={})
    
    # Parse structured output
    errors = parse_pytest_failures(result.stdout)
    
    return StructuredFeedback(
        success=False,
        errors=errors,
        warnings=[],
        context={"stdout": result.stdout[:1000]}  # Truncate
    )
```

**Rationale:** Structured data helps agents focus on actionable information. Raw logs contain noise.

### 3. Cost Controls Are Infrastructure, Not Afterthoughts

**Problem:** Long-running workflows can rack up unexpected LLM API costs.

**Solution:**

```python
class CostBudget:
    def __init__(self, max_tokens: int, max_dollars: float):
        self.max_tokens = max_tokens
        self.max_dollars = max_dollars
        self.tokens_used = 0
        self.dollars_spent = 0.0
    
    def check(self, tokens: int, cost: float):
        """Raise exception if budget exceeded."""
        if self.tokens_used + tokens > self.max_tokens:
            raise BudgetExceeded(f"Token budget exceeded: {self.tokens_used}/{self.max_tokens}")
        
        if self.dollars_spent + cost > self.max_dollars:
            raise BudgetExceeded(f"Cost budget exceeded: ${self.dollars_spent}/${self.max_dollars}")
        
        self.tokens_used += tokens
        self.dollars_spent += cost

# Usage
budget = CostBudget(max_tokens=100_000, max_dollars=5.0)

for iteration in range(MAX_ITERATIONS):
    result = agent.run(task)
    budget.check(result.tokens_used, result.cost)
```

**Rationale:** Budget guards prevent surprise bills. Make budgets fail-fast, not post-mortem.

### 4. Human Review Gates for High-Stakes Actions

**Problem:** Autonomous deployments or external API calls can cause real damage.

**Solution:**

```python
class ApprovalGate:
    def require_approval(self, action: str, context: dict) -> bool:
        """
        Block execution until human approves.
        Returns True if approved, False if rejected.
        """
        print(f"\n🚦 Approval required for: {action}")
        print(f"Context: {json.dumps(context, indent=2)}")
        
        while True:
            response = input("Approve? [y/n]: ").lower()
            if response == "y":
                return True
            elif response == "n":
                return False

# Usage
gate = ApprovalGate()

if environment == "production":
    if not gate.require_approval("Deploy to production", {"version": version}):
        raise Exception("Deployment rejected by human")

deploy(environment, version)
```

**Rationale:** Fully autonomous is not always better. High-stakes actions should have human confirmation.

### 5. Observability: Log Everything

**Problem:** When autonomous workflows fail, debugging is impossible without logs.

**Solution:**

```python
import structlog

logger = structlog.get_logger()

def agentic_workflow(task: str):
    logger.info("workflow_started", task=task)
    
    for iteration in range(MAX_ITERATIONS):
        logger.info("iteration_started", iteration=iteration, task=task)
        
        result = agent.run(task)
        
        logger.info(
            "iteration_completed",
            iteration=iteration,
            success=result.success,
            tokens_used=result.tokens_used,
            cost=result.cost,
            errors=result.errors
        )
        
        if result.success:
            logger.info("workflow_completed", task=task, iterations=iteration+1)
            return result
        
        task = update_task(result)
    
    logger.warning("workflow_max_iterations", task=task)
    return result
```

**Rationale:** Structured logs enable post-mortem analysis, cost attribution, and workflow optimization.

## When Agentic Workflows Beat Manual Development

### Characteristics of Agent-Friendly Tasks

✅ **Structured feedback loops** - Tests/linters provide clear success/failure signals
✅ **Repetitive patterns** - Same task across many files (refactoring, test generation)
✅ **Well-defined success criteria** - "All tests pass" is unambiguous
✅ **Existing test coverage** - Agents can verify changes didn't break things
✅ **Deterministic validation** - Can programmatically check correctness

### Characteristics of Manual-Only Tasks

❌ **Require deep context** - Architectural decisions, business logic nuances
❌ **Subjective quality** - UX design, narrative documentation
❌ **External coordination** - Customer communication, team alignment
❌ **Novel problem-solving** - First-time infrastructure, greenfield architecture
❌ **High-stakes irreversible** - Production data migrations, external API changes

## The Developer Role Is Changing

**2024:** Developers write code, AI suggests next line
**2026:** Developers specify outcomes, AI implements multi-step workflows
**2030 (projected):** Developers architect systems, AI handles implementation details

The shift is real. In 2026, developers using agentic coding tools report:
- **46% of code** written by AI agents (up from 12% in 2024)
- **67% time savings** on repetitive tasks (testing, refactoring, docs)
- **28% fewer production bugs** (automated testing + review)
- **2.3x faster** time-to-PR for straightforward features

But the role hasn't disappeared—it's evolved. Developers now:
- **Design** system architecture and interfaces
- **Review** agent-generated code for correctness and intent
- **Debug** when agents get stuck or produce wrong outputs
- **Refine** workflow prompts and feedback loops for better results

The key skill is knowing **when to delegate** (agent-friendly tasks) and **when to implement manually** (requires deep context or judgment).

## The Meta-Lesson

**Agentic coding is not magic—it's infrastructure.** The feedback loop (analyze → act → verify → fix → repeat) is the primitive that enables autonomous workflows. Everything else—test generation, refactoring, deployment—is an application of that pattern.

**Start simple:**
1. Identify a repetitive task with clear success criteria
2. Build a basic loop: agent action → programmatic validation
3. Add iteration on failure
4. Add cost/time limits
5. Add observability

**Iterate based on data:**
- Track success rate (what % of workflows complete without human intervention)
- Measure cost per task
- Monitor iteration counts (how many loops before success)
- Log failure modes (where do agents get stuck)

**Don't over-automate:**
- High-stakes actions need human review
- Complex problems still need human reasoning
- Agent-generated code needs human review for intent

The future is collaborative: agents handle repetitive implementation, humans focus on design, judgment, and the problems only humans can solve.

---

**Related:** [Orchestration Patterns](orchestration-patterns.md) | [Memory Systems](memory-systems.md) | [Production Reliability](../3-production/reliability-guardrails.md)
