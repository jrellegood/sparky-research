# Agent Orchestration and Design Patterns

---
**Metadata**
- Last Updated: 2026-04-05
- Primary References:
  - "LLMs as CPUs, Agents as Processes: Operating System Architecture" (Sparky Research, 2026-03-18)
  - "Four Emerging Agentic Patterns" (Sparky Research, 2026-03-21)
  - "Multi-Model Routing: Architecture Over Intelligence" (Sparky Research, 2026-03-22)
  - "Planning & Task Decomposition: Why Your Agent Fails at Complex Goals" (Sparky Research, 2026-03-23)
  - "LangGraph vs Temporal vs Custom Orchestrators: The 2026 Decision Matrix" (Sparky Research, 2026-03-30)
  - "The Convergence Problem: How 100 Agents Produce One Coherent Result" (Sparky Research, 2026-03-31)
  - "Google's 421-Page Agentic Design Patterns" (Sparky Research, 2026-03-24)
  - "AI Agents in Production: The Reliability Gap" (Sparky Research, 2026-03-27)
- Staleness Risk: **Low** (updated with multi-agent convergence patterns at scale)
- Next Review: 2026-07-05
---

## The Fundamental Architecture

**Agents are not models.** This is the first mistake most teams make. An LLM is a reasoning engine—a CPU that processes tokens and generates predictions. An agent is a **loop** wrapped around that engine, with state management, tool access, and termination logic.

Understanding this distinction is critical. When your agent fails, the problem is rarely "the model isn't smart enough." It's usually "the loop is poorly designed."

### The Minimal Agent Loop

Strip away all complexity and you get this:

```python
def agent_loop(task: str, max_iterations: int = 10):
    state = {"task": task, "history": [], "complete": False}
    
    for i in range(max_iterations):
        # 1. Reason: Ask LLM what to do next
        action = llm.generate(state)
        
        # 2. Act: Execute the action
        result = execute_action(action)
        
        # 3. Observe: Update state with results
        state["history"].append({"action": action, "result": result})
        
        # 4. Terminate: Check if we're done
        if should_terminate(state):
            state["complete"] = True
            break
    
    return state
```

Four components define every agent:
1. **LLM** - The reasoning engine
2. **Loop** - Iterative execution
3. **Tools** - Actions the agent can take
4. **Termination** - How the loop exits

Everything else—ReAct, Reflection, Planning, Multi-Agent orchestration—is about making this loop more robust, efficient, or capable.

## The LLM-as-CPU Analogy

| Computer Architecture | Agentic AI | Why It Matters |
|----------------------|------------|----------------|
| CPU | LLM | Processes instructions, but needs surrounding infrastructure |
| Process | Agent | Loop with state, tools, and termination logic |
| Operating System | Orchestration Layer | Schedules agents, manages state, enforces safety |
| Memory (RAM) | Context Window | Fast but limited working space |
| Disk Storage | Long-Term Memory | Persistent but requires retrieval |
| System Calls | Tool/Function Calls | Interface to external capabilities |
| Process Scheduler | Multi-Agent Router | Decides which agent runs when |

**The key insight:** Just as you wouldn't run a CPU without an OS, you shouldn't run an LLM without orchestration infrastructure. The orchestration layer provides:

- **State management**: External state that survives crashes
- **Observability**: Logging, metrics, debugging
- **Safety**: Sandboxing, validation, guardrails
- **Resilience**: Retry logic, fallback strategies, circuit breakers

## Established Design Patterns

### 1. ReAct (Reason + Act)

**Pattern:** Alternate between reasoning and acting. The agent thinks out loud before each action.

**Structure:**
```
Thought: I need to find the capital of France
Action: search("capital of France")
Observation: Paris is the capital of France
Thought: I found the answer, I can respond now
Action: finish("Paris")
```

**When to use:**
- Tasks requiring multi-step problem solving
- When you need an audit trail of reasoning
- Error debugging (reasoning steps show where logic failed)

**Production gotchas:**
- Token-heavy: 2-3x more tokens than direct generation
- Reasoning quality varies by model (GPT-4 > GPT-3.5 for complex tasks)
- Can hallucinate plausible-sounding but wrong reasoning

**Implementation tip:** Use structured prompts that force the "Thought:" prefix. Without it, models often skip reasoning and jump to action.

### 2. Reflection (Self-Critique Loop)

**Pattern:** After generating an output, critique it and regenerate. Repeat N times or until quality threshold met.

**Structure:**
```python
def reflect(task, max_rounds=3):
    output = generate(task)
    
    for i in range(max_rounds):
        critique = evaluate(output, task)
        if critique["quality"] > threshold:
            break
        output = regenerate(task, output, critique)
    
    return output
```

**When to use:**
- High-stakes outputs (code, legal text, medical advice)
- When cost of failure >> cost of iteration
- Tasks where quality improves with revision

**Cost analysis:**
- 3x tokens for typical 3-round reflection
- Quality gain: 10-20% improvement in most benchmarks
- Diminishing returns after 3 rounds

**When NOT to use:**
- Simple lookups or classification tasks
- Real-time latency requirements (<2s)
- Low-cost, high-volume scenarios

### 3. Planning & Task Decomposition

**Pattern:** Decompose complex goals into subtasks before execution. Create a plan, then execute step-by-step with adaptation.

#### Why Planning Matters

**ReAct agents think one step ahead** (reactive). **Planning agents think many steps ahead** (anticipatory).

Planning helps with:
- **Global constraints:** Some requirements only visible when viewing the whole problem
- **Reduced redundancy:** Avoid fetching the same document three times
- **Recovery scaffolding:** When step 4 fails, you know steps 3 and 5 for repair context

#### Task Decomposition Strategies

**1. Hierarchical Decomposition:**
Break complex goals into progressively simpler subgoals.

```
"Write research report on climate change"
├─ Gather sources
│  ├─ Search academic databases
│  ├─ Search news archives
│  └─ Identify expert opinions
├─ Extract key findings
│  └─ For each source, summarize key claims
├─ Organize by theme
│  └─ Cluster findings by topic
└─ Write the report
   ├─ Draft intro
   ├─ Body sections
   └─ Conclusion
```

**2. Sequential vs Parallel:**
Identify data dependencies to enable parallelism.

- **Sequential:** Summarizing documents must follow searching for them
- **Parallel:** Searching three databases can happen simultaneously

**3. Five Decomposition Approaches:**

- **Chain-of-Thought:** Break reasoning into explicit steps
- **Least-to-Most:** Solve simplest subproblem first, use solution for next
- **Divide-and-Conquer:** Split problem into independent pieces, solve separately
- **Goal Decomposition:** Backward-chain from goal to current state
- **Plan-Sketch Refinement:** High-level plan first, then detail each step

**What makes good decomposition:**
- **Complete:** All necessary steps included
- **Non-redundant:** No duplicate work
- **Well-specified interfaces:** Clear what each step produces/consumes
- **Appropriately granular:** Not too vague ("gather sources") nor too detailed ("type 'climate' into search box")

#### Five Planning Architectures

**1. Plan-and-Execute (Simple, Brittle)**

Generate complete plan upfront, execute sequentially.

```python
# 1. Plan
plan = llm.generate("Break down: " + task)

# 2. Execute
for step in plan.steps:
    result = execute_tool(step)
    
# 3. Return results
return aggregate(results)
```

**Pros:** Simple, explicit structure  
**Cons:** Brittle (plan wrong → everything fails), no adaptation

**2. ReWOO (Dependencies Enable Parallelism)**

Explicit dependency graph, parallel execution where possible.

```python
# 1. Plan with dependencies
plan = llm.generate_dag(task)  # Returns DAG with dependencies

# 2. Execute with parallelism
results = {}
while plan.has_unfinished():
    ready_tasks = plan.get_ready_tasks()  # No unmet dependencies
    results.update(parallel_execute(ready_tasks))
    plan.mark_complete(ready_tasks)

# 3. Solve
return llm.aggregate(results)
```

**Pros:** Parallel execution, explicit dependencies  
**Cons:** Still no mid-execution replanning

**3. Tree-of-Thought (Search Over Reasoning)**

Explore multiple reasoning paths, backtrack when stuck.

```python
def tree_search(task, max_depth=5):
    frontier = [initial_state(task)]
    
    for depth in range(max_depth):
        next_frontier = []
        
        for state in frontier:
            # Generate 3-5 possible next steps
            candidates = llm.generate_candidates(state, n=3)
            
            # Score each candidate
            for candidate in candidates:
                score = evaluate(candidate)
                if score > threshold:
                    next_frontier.append(candidate)
        
        frontier = sorted(next_frontier, key=lambda s: s.score)[:beam_width]
        
        # Check if any solution found
        for state in frontier:
            if is_complete(state):
                return state
```

**Pros:** Robust to dead ends, explores alternatives  
**Cons:** Expensive (3-10x token cost), slow

**4. PlanReAct (Most Common Production Pattern)**

Initial plan + ReAct execution with revision capability.

```python
# 1. Plan
plan = llm.generate_plan(task)

# 2. Execute with adaptation
for step in plan.steps:
    thought = llm.reason(step, current_state)
    action = llm.decide_action(thought)
    result = execute_tool(action)
    
    # 3. Check if replan needed
    if requires_replanning(result):
        plan = llm.revise_plan(plan, current_state, result)
```

**Pros:** Upfront structure + mid-execution adaptation  
**Cons:** Replanning logic can be complex

**5. Graph-Based (Explicit DAG Orchestration)**

LangGraph-style state machine with explicit branching/loops.

```python
from langgraph.graph import StateGraph

graph = StateGraph(AgentState)
graph.add_node("plan", generate_plan)
graph.add_node("execute_step", execute_next_step)
graph.add_node("validate", validate_result)
graph.add_node("replan", revise_plan)

graph.add_edge("plan", "execute_step")
graph.add_conditional_edges("validate", {
    "success": "execute_step",  # Next step
    "failure": "replan",         # Revise plan
    "complete": END              # Done
})
```

**Pros:** Explicit control flow, visual debugging, human-in-loop gates  
**Cons:** More code, requires framework (LangGraph/Temporal)

#### Plan Execution Challenges

**Context window management:**
- Raw plan + all tool results can overflow context
- Solution: Hierarchical summarization or structured memory (see Memory Systems chapter)

**Tool failures:**
Three types:
1. **Recoverable:** Retry with backoff
2. **Fixable:** Revise parameters and retry
3. **Plan-invalidating:** Replan from scratch

**Semantic failures:**
Tool succeeds but result doesn't make sense. Detect via validation step.

#### Plan Revision & Recovery

**Three replanning triggers:**
1. **Execution failure:** Tool returned error
2. **Observation surprise:** Result contradicts assumptions
3. **Goal clarification:** User provides new info

**Three replanning strategies:**
1. **Local repair:** Fix just the failing step
2. **Suffix replanning:** Keep completed steps, replan remainder
3. **Full replanning:** Start over with new knowledge

**Reflexion pattern:** Before replanning, self-critique to understand what went wrong. Store failure modes as "verbal gradient" to avoid repeating mistakes.

#### When NOT to Plan

- **Single-step tasks:** Overhead exceeds benefit
- **Highly dynamic environments:** Plan will be immediately obsolete
- **Exploratory work:** Discovery-driven, not goal-driven
- **Tight cost constraints:** Planning adds 20-50% token overhead

**Production takeaway:** Start with PlanReAct. Add Tree-of-Thought only when hitting clear dead-end problems. Most teams over-plan; simple ReAct often sufficient.

## Emerging Patterns (Production-Tested, Not Yet Standard)

### 4. Dry-Run Harness

**Pattern:** Simulate agent actions in a sandbox before executing in production. Validate outcomes, check for errors, optionally request human approval—then run for real.

**Architecture:**
```python
class DryRunHarness:
    def execute(self, action, dry_run=True):
        if dry_run:
            # Run in sandbox
            result = sandbox.simulate(action)
            
            # Validate expected outcomes
            if not self.validate(result):
                return {"status": "rejected", "reason": result.error}
            
            # Optional: Human approval gate
            if self.requires_approval(action):
                if not get_approval(action, result):
                    return {"status": "rejected", "reason": "user declined"}
            
            # Now run for real
            return sandbox.execute_production(action)
        else:
            return direct_execute(action)
```

**When to use:**
- High-stakes workflows (financial transactions, infrastructure changes)
- Code generation and execution
- External API mutations (POST/PUT/DELETE)

**Sandbox options:**
- **Docker containers**: Fast (~100ms overhead), good isolation
- **gVisor**: Stronger kernel isolation (~2x Docker overhead)
- **MicroVMs (Firecracker)**: VM-level security (~500ms-1s startup)

**Production gotcha:** State divergence between sandbox and production. Keep sandbox fresh through periodic sync.

**Graduation strategy:** As agent reliability improves (success rate >99%), selectively graduate certain action types to direct execution.

### 5. Blackboard Architecture

**Pattern:** Shared workspace where multiple agents contribute asynchronously without direct coordination. Agents read from and write to the blackboard; a control unit decides when to invoke which agent.

**Origins:** Revived from HEARSAY-II speech recognition system (1970s CMU). Originally used for combining phoneme recognition, syntax parsing, and semantic interpretation.

**Three components:**

1. **Blackboard (shared workspace):**
```python
class Blackboard:
    def __init__(self):
        self.data = {}  # Shared state
        self.locks = {}  # Concurrency control
    
    def read(self, key):
        return self.data.get(key)
    
    def write(self, key, value, agent_id):
        with self.locks.get(key, threading.Lock()):
            self.data[key] = {
                "value": value,
                "author": agent_id,
                "timestamp": time.time()
            }
```

2. **Agents (specialists):**
Each agent monitors the blackboard for relevant state changes, processes data, and writes results back.

```python
class SpecialistAgent:
    def should_activate(self, blackboard_state):
        # Check if this agent's expertise is needed
        pass
    
    def process(self, blackboard):
        # Read relevant data, do work, write results
        pass
```

3. **Control Unit (scheduler):**
Decides which agent to activate next based on blackboard state.

```python
class ControlUnit:
    def schedule(self, blackboard, agents):
        for agent in agents:
            if agent.should_activate(blackboard.data):
                agent.process(blackboard)
```

**When to use:**
- Loosely coupled multi-agent systems
- Asynchronous workflows (agents work at different speeds)
- Complex problems requiring diverse expertise

**When NOT to use:**
- Tightly coordinated workflows (use explicit orchestration)
- Real-time latency requirements (scheduling overhead)
- Simple sequential tasks (just use a pipeline)

**Production gotcha:** Blackboard can become a bottleneck. Use fine-grained locking (per-key) rather than global locks.

### 6. Meta-Controller Pattern

**Pattern:** Top-level orchestrator that routes tasks to specialized sub-agents. The meta-controller doesn't solve tasks—it decides which agent should.

**Three routing strategies:**

**Rule-based (deterministic):**
```python
def route(task):
    if "code" in task.lower():
        return CodeAgent()
    elif "math" in task.lower():
        return MathAgent()
    else:
        return GeneralAgent()
```

**LLM-based (flexible):**
```python
def route(task):
    routing_prompt = f"""
    Task: {task}
    Available agents: CodeAgent, MathAgent, ResearchAgent, GeneralAgent
    Which agent should handle this? Return JSON: {{"agent": "name", "reasoning": "why"}}
    """
    decision = llm.generate(routing_prompt)
    return get_agent(decision["agent"])
```

**Hybrid (fast + smart):**
```python
def route(task):
    # First pass: cheap classification
    category = classifier.predict(task)  # Fast ML classifier
    
    if category == "ambiguous":
        # Second pass: LLM-based routing for edge cases
        return llm_route(task)
    else:
        return rule_route(category)
```

**When to use:**
- 5+ specialized agents with distinct expertise
- Tasks naturally partition by domain (code/math/research/writing)
- Cost optimization (route simple tasks to cheaper agents)

**Production pattern:** Start with rule-based routing, upgrade to LLM-based for edge cases. Hybrid approach gives you 80% fast routing, 20% smart handling.

### 7. Reflexive Agent

**Pattern:** The agent decides in real-time whether to reason deeply (chain-of-thought) or act directly based on task complexity and confidence.

**Decision logic:**
```python
def execute(task):
    # Quick confidence check
    confidence = quick_classify(task)
    
    if confidence > 0.9:
        # Simple task, direct execution
        return llm.generate(task)
    elif confidence < 0.5:
        # Complex task, full reasoning
        return react_loop(task)
    else:
        # Middle ground: lightweight reasoning
        return one_shot_cot(task)
```

**Confidence strategies:**

1. **Embedding similarity:** Compare task to known-easy examples
2. **LLM self-assessment:** Ask model to rate task difficulty (cheap prompt)
3. **Keyword heuristics:** "What's 2+2?" vs "Prove the Riemann Hypothesis"

**When to use:**
- Mixed workloads (trivial + complex tasks)
- Cost optimization (avoid expensive reasoning for simple tasks)
- Latency-sensitive applications (fast path for easy tasks)

**Example impact:** A customer support bot routing 80% of "password reset" questions to direct answers, 20% of complex account issues to full reasoning → 60% token savings.

## Multi-Model Routing: Architecture Over Intelligence

**Core thesis:** Different models excel at different tasks. Production agents route to the right model for each step, not one expensive model for everything.

### Model Strengths Matrix

| Model | Best For | Cost | Speed |
|-------|----------|------|-------|
| GPT-4o / Claude 3.5 Opus | Complex reasoning, code generation, planning | High | Medium |
| Claude 3.5 Sonnet | Long context, summarization, narrative | Medium-High | Medium |
| GPT-4o-mini / Claude 3 Haiku | Simple lookups, classification, cheap routing | Low | Fast |
| DeepSeek-V3 / Qwen | Structured extraction, data transformation | Very Low | Fast |
| Mixtral / Mistral | Bulk tasks, entity recognition, validation | Low | Fast |

### Routing Strategies

**1. Static Routing (UI-driven):**
Different features/modules route to different models. Content generation UI → GPT-4. Data extraction UI → DeepSeek.

**Pros:** Simple, predictable
**Cons:** No adaptability

**2. Semantic Routing (embedding-based):**
Embed the task, compare to labeled examples, route based on nearest neighbor.

```python
def semantic_route(task):
    task_embedding = embed(task)
    nearest = find_nearest(task_embedding, labeled_examples)
    return MODEL_MAP[nearest.category]
```

**Pros:** Fast (<10ms), scalable
**Cons:** Limited to predefined categories

**3. LLM-Assisted Routing (classifier model):**
Use a cheap model to classify the task, route based on classification.

```python
def llm_route(task):
    classification = cheap_llm.classify(task)  # GPT-4o-mini
    if classification == "complex_reasoning":
        return GPT_4
    elif classification == "data_extraction":
        return DEEPSEEK
    else:
        return HAIKU
```

**Pros:** Nuanced decisions, handles novel tasks
**Cons:** Extra LLM call (50-100ms latency, minor cost)

**4. Hybrid Routing:**
Semantic routing for common cases, LLM fallback for ambiguous/novel tasks.

**Real-world example:** Research agent routing factual history questions to Haiku, complex math problems to Sonnet → **83% cost savings** with minimal quality loss.

### Performance-Based Routing

**Cost guards:**
```python
def route_with_budget(task, budget_remaining):
    if budget_remaining < 0.01:  # Low budget
        return CHEAP_MODEL
    elif task_complexity > 0.8:
        return EXPENSIVE_MODEL
    else:
        return MID_TIER_MODEL
```

**Latency thresholds:**
```python
def route_with_latency(task, max_latency_ms):
    if max_latency_ms < 500:
        return FAST_LOCAL_MODEL
    else:
        return CLOUD_MODEL
```

**Availability fallbacks:**
```python
def route_with_fallback(task, primary_model):
    try:
        return primary_model.generate(task, timeout=2)
    except TimeoutError:
        return fallback_model.generate(task)
```

## DAG-Based Orchestration (LangGraph Pattern)

**Pattern:** Represent workflows as directed acyclic graphs where nodes are functions (potentially different models) and edges are transitions.

**Example: Research workflow**
```
[Query Analysis] → [Web Search] → [Content Extraction]
                ↓                       ↓
            [Clarify]              [Summarize] → [Final Report]
                                        ↓
                                  [Fact Check]
```

Each node can route to a different model:
- Query Analysis → Claude 3 Haiku (cheap classification)
- Web Search → Tool call (no LLM)
- Content Extraction → DeepSeek-V3 (fast structured extraction)
- Summarize → Claude 3.5 Sonnet (long context handling)
- Fact Check → GPT-4o (high accuracy validation)

**Explicit failure paths:**
```python
graph = StateGraph()
graph.add_node("extract", extract_fn)
graph.add_node("validate", validate_fn)
graph.add_node("retry", retry_extraction)

graph.add_edge("extract", "validate")
graph.add_conditional_edges("validate", {
    "success": END,
    "failure": "retry"
})
```

**When to use:**
- Multi-step workflows with clear dependencies
- When different steps need different models
- When you need explicit retry/failure handling

## Orchestration Best Practices

### 1. External State Management

**Anti-pattern:** Storing state in-memory within the agent loop
**Why it fails:** Process crashes, debugging impossible, no recovery

**Production pattern:** External state in Redis/database
```python
class Agent:
    def __init__(self, state_store):
        self.state = state_store  # Redis/Postgres/etc
    
    def execute_step(self):
        current_state = self.state.get(self.task_id)
        # ... do work ...
        self.state.set(self.task_id, updated_state)
```

**Benefits:**
- Crash recovery: Resume from last checkpoint
- Debugging: Inspect state at any point in the loop
- Multi-agent coordination: Shared state visibility

### 2. Zero-Trust Execution

**Principle:** Validate every tool output, sandbox every execution, timeout every operation.

**Validation:**
```python
def execute_tool(tool_call):
    # 1. Validate schema
    if not validate_schema(tool_call):
        raise ValidationError("Invalid tool call format")
    
    # 2. Sandbox execution
    result = sandbox.run(tool_call, timeout=5)
    
    # 3. Validate output
    if not validate_output(result):
        raise ValidationError("Tool returned invalid output")
    
    return result
```

**Timeouts:**
- Tool calls: 5 seconds max
- LLM generation: 30 seconds max
- Total agent loop: Task-dependent (e.g., 5 minutes for research)

### 3. Observability

**Minimum viable observability:**
- **Logs:** Every LLM call (prompt + response + tokens + latency)
- **Metrics:** Token usage, cost, success rate, latency percentiles
- **Traces:** Execution path through the agent loop

**Example instrumentation:**
```python
@trace_agent_step
def execute_step(state):
    start = time.time()
    try:
        result = llm.generate(state)
        log_success(step="generate", tokens=result.tokens, latency=time.time() - start)
        return result
    except Exception as e:
        log_failure(step="generate", error=str(e))
        raise
```

**Key metrics to track:**
- **Token efficiency:** Useful work / total tokens
- **Success rate:** Completed tasks / attempted tasks
- **Mean time to failure:** How long until the agent gets stuck
- **Cost per task:** Total API cost / completed tasks

### 4. Termination Logic

**Why it matters:** Without robust termination, agents loop infinitely.

**Three termination strategies:**

**Max iterations (hard limit):**
```python
for i in range(max_iterations):
    # ... agent loop ...
    if i == max_iterations - 1:
        raise MaxIterationsError()
```

**Goal completion (task-specific):**
```python
if "FINAL_ANSWER:" in agent_output:
    return extract_answer(agent_output)
```

**Confidence threshold:**
```python
if agent.confidence > 0.95:
    return agent.output
elif iterations > 10:
    raise LowConfidenceError()
```

**Production pattern:** Combine all three. Max iterations as safety, goal completion as success, confidence as early exit.

## Orchestration Frameworks: LangGraph vs Temporal vs Custom

**The decision:** How do you turn "talented freelancer" into "reliable workflow engine"?

By March 2026, three viable approaches have emerged:

### 1. LangGraph (Graph-Based State Machines)

**Mental model:** Your agent is a flowchart where boxes are actions and arrows are conditional transitions.

**Core primitives:**
- **State schema:** Typed dictionary with reducer functions (accumulate vs overwrite)
- **Nodes:** Functions that read state, do work, update state
- **Edges:** Unconditional (A always → B) or conditional (router functions)
- **Checkpointing:** Persist state at every step for recovery/debugging

**Minimal example:**
```python
from langgraph.graph import StateGraph, END

class AgentState(TypedDict):
    messages: list
    intent: str
    customer_id: str | None

async def classify_intent(state: AgentState) -> AgentState:
    intent = await llm.classify(state["messages"][-1])
    return {"intent": intent}

graph = StateGraph(AgentState)
graph.add_node("classify", classify_intent)
graph.add_conditional_edges("classify", route_after_classify)

# Checkpointing for durability
from langgraph.checkpoint.postgres import PostgresSaver
checkpointer = PostgresSaver.from_conn_string("postgresql://...")
app = graph.compile(checkpointer=checkpointer)
```

**Human-in-the-loop with interrupt():**
```python
from langgraph.types import interrupt

async def request_approval(state: AgentState):
    if state["order"]["amount"] > 10000:
        approval = interrupt({
            "question": "Approve this $100+ refund?",
            "context": state["order"]
        })
        return {"approval_status": approval}
```

Graph pauses until human responds via API.

**When to use:**
- Complex branching logic (approval workflows, conditional routing)
- Human-in-the-loop requirements
- Need visual debugging (graph = diagram)
- <10-step workflows
- Python-only teams

**Trade-offs:**
- **Python-only:** No TypeScript/Go/Rust support
- **State management overhead:** Checkpointing adds 50-100ms per step
- **Learning curve:** Graph model less intuitive than imperative code

### 2. Temporal (Durable Workflow Engine)

**Mental model:** Your agent is an async function that survives crashes, deploys, and restarts.

**Core concepts:**
- **Workflows:** Durable functions that can run for hours/days
- **Activities:** Individual work units (API calls, LLM calls, tool execution)
- **Timers:** Built-in delays and timeouts
- **Signals:** External events can interrupt workflows

**Minimal example:**
```python
from temporalio import workflow, activity
from datetime import timedelta

@activity.defn
async def call_llm(prompt: str) -> str:
    return await llm.generate(prompt)

@activity.defn  
async def execute_tool(tool_call: dict) -> dict:
    return await run_tool(tool_call)

@workflow.defn
class AgentWorkflow:
    @workflow.run
    async def run(self, task: str) -> str:
        # Durable loop - survives crashes/deploys
        for i in range(10):
            # Call LLM (activity with retry policy)
            response = await workflow.execute_activity(
                call_llm,
                task,
                start_to_close_timeout=timedelta(seconds=30),
                retry_policy=RetryPolicy(maximum_attempts=3)
            )
            
            # Execute tool if needed
            if response.has_tool_call:
                result = await workflow.execute_activity(
                    execute_tool,
                    response.tool_call,
                    start_to_close_timeout=timedelta(minutes=5)
                )
                task = f"{task}\n\nTool result: {result}"
            else:
                return response.text
```

**Why Temporal wins at durability:**
- Workflow pauses, server crashes, workflow resumes from exact same point
- No checkpoint databases to manage (Temporal handles it)
- Timeouts/retries are first-class: `start_to_close_timeout`, `retry_policy`

**When to use:**
- Long-running workflows (hours to days)
- Mission-critical tasks (can't afford data loss)
- Need built-in retry/timeout policies per activity
- Multi-service orchestration (Temporal Workers in different languages/services)
- Workflows that outlive deployments

**Trade-offs:**
- **Infrastructure complexity:** Run Temporal server cluster (or pay for Temporal Cloud)
- **Latency overhead:** 50-100ms per activity invocation
- **Deterministic workflow code:** Can't use random(), time.time() directly (must go through Temporal APIs)
- **Learning curve:** Workflow vs activity distinction takes time

### 3. Custom Orchestrators (Roll Your Own)

**Mental model:** Direct async/await with explicit state management.

**Minimal implementation (~200 lines):**
```python
class CustomOrchestrator:
    def __init__(self):
        self.state_store = Redis()  # or PostgreSQL
    
    async def execute_workflow(self, workflow_id: str, steps: list):
        state = await self.state_store.get(workflow_id) or {}
        
        for step in steps:
            # Skip completed steps (resume logic)
            if step["id"] in state.get("completed", []):
                continue
            
            # Check dependencies
            if not self._dependencies_met(step, state):
                continue
            
            # Execute with retry
            result = await self._execute_with_retry(step, max_attempts=3)
            
            # Save state
            state["completed"].append(step["id"])
            state["results"][step["id"]] = result
            await self.state_store.set(workflow_id, state)
        
        return state["results"]
    
    async def _execute_with_retry(self, step, max_attempts):
        for attempt in range(max_attempts):
            try:
                return await step["fn"](step["args"])
            except RetryableError as e:
                if attempt == max_attempts - 1:
                    raise
                await asyncio.sleep(2 ** attempt)  # Exponential backoff
```

**Dependency-aware parallel execution:**
```python
async def execute_dag(steps_dag):
    completed = set()
    results = {}
    
    while len(completed) < len(steps_dag):
        # Find ready steps (dependencies met)
        ready = [s for s in steps_dag 
                 if s["id"] not in completed 
                 and all(dep in completed for dep in s["deps"])]
        
        # Execute in parallel
        tasks = [execute_step(s) for s in ready]
        step_results = await asyncio.gather(*tasks)
        
        # Update state
        for step, result in zip(ready, step_results):
            completed.add(step["id"])
            results[step["id"]] = result
    
    return results
```

**When to use:**
- Simple workflows (<10 steps)
- Performance-critical paths (avoid framework overhead)
- Full control over retry/timeout logic
- No budget for Temporal infrastructure
- Team prefers explicit code over framework magic

**Trade-offs:**
- **No persistence by default:** Must implement checkpointing yourself
- **No observability by default:** Must add logging/metrics
- **More code:** You own the orchestration logic
- **Debugging harder:** No framework-provided visualizations

### Decision Matrix

| Criteria | LangGraph | Temporal | Custom |
|----------|-----------|----------|--------|
| **Workflow Duration** | Minutes | Hours to days | Minutes |
| **Branching Complexity** | High (graph model) | Medium (code-based) | Medium (code-based) |
| **Human-in-Loop** | Built-in (interrupt) | Via signals | Manual implementation |
| **Durability** | Checkpoint DB required | Built-in (Temporal Server) | Manual (Redis/Postgres) |
| **Performance** | 50-100ms/step overhead | 50-100ms/activity overhead | ~5ms (no framework) |
| **Observability** | Graph visualization | Temporal UI | DIY (Datadog/etc) |
| **Language Support** | Python only | Python, Go, TypeScript, Java | Any |
| **Learning Curve** | Medium (graph model) | High (workflow/activity model) | Low (pure async/await) |
| **Infrastructure** | App + checkpoint DB | App + Temporal cluster | App + state store |
| **Best For** | Complex approval workflows | Mission-critical long tasks | Simple performance-critical |

### Hybrid Production Patterns

Most teams don't pick one exclusively:

**Pattern 1: Temporal top-level + LangGraph for AI logic**
- Temporal orchestrates multi-hour workflow
- Specific AI-heavy steps use LangGraph subgraphs
- Combines durability (Temporal) with AI-friendly branching (LangGraph)

**Pattern 2: LangGraph with selective checkpointing**
- Checkpoint only before expensive/risky steps
- Reduces overhead from 100ms/step to 10ms/step
- Trade durability for performance on low-risk steps

**Pattern 3: Custom orchestrator + Temporal for batch**
- Real-time requests use custom (low latency)
- Background/batch jobs use Temporal (durability)

**Common mistake:** Picking LangGraph because it's popular, not because it fits. Most workflows are <5 steps and don't need graph-based orchestration. Start custom, upgrade when you hit clear limits.

### Gartner Prediction Reality Check

Gartner says 40% of enterprises will adopt agentic capabilities by end-2026. **Also says 40% of projects will fail by 2027 due to unreliable execution.**

Translation: Most teams will over-invest in orchestration frameworks without fixing the fundamentals (good tool design, proper error handling, realistic termination logic). Architecture beats tooling.

## When to Use Multiple Agents

**Single-agent is usually enough.** Don't cargo-cult multi-agent just because it sounds sophisticated.

**Split into multiple agents when:**
- **>10 tools** - Single agent struggles with too many function signatures
- **Specialized contexts** - Math agent needs different prompts than code agent
- **Parallel execution** - Research + summarization can run concurrently
- **Isolation** - Untrusted code execution should be a separate agent

**Keep single agent when:**
- **<5 tools** - Single agent handles this fine
- **Sequential workflow** - No parallelism benefits
- **Shared context** - All steps need same background knowledge

## Production Failure Modes

### 1. Infinite Loops

**Cause:** Termination logic fails, agent never converges
**Example:** Agent searches → summarizes → re-searches same query

**Fix:**
- Hard iteration limit
- Detect repeated actions (if last 3 actions identical, abort)
- Confidence-based early exit

### 2. Tool Call Explosions

**Cause:** Agent calls every tool "just in case"
**Example:** "What's the weather?" → searches web, checks database, runs code

**Fix:**
- Explicit planning phase ("Which tools do I actually need?")
- Tool call budget (max 5 calls per task)
- Reflection ("Did I actually need that?")

### 3. State Corruption

**Cause:** Concurrent writes to shared state without locking
**Example:** Two agents update user preferences simultaneously

**Fix:**
- Optimistic locking with version numbers
- Per-key locks in shared state
- Event sourcing (append-only log)

### 4. Cost Runaway

**Cause:** Expensive operations in tight loops
**Example:** 3-round reflection with GPT-4 on every response

**Fix:**
- Budget guards (abort if cost > threshold)
- Model routing (use cheap models when possible)
- Cost attribution (track per-task spend)

### 5. Context Overflow

**Cause:** Stuffing too much history into context window
**Example:** Research agent includes 50 search results in next LLM call

**Fix:**
- Hierarchical summarization (see Memory Systems chapter)
- Selective context (only include relevant excerpts)
- Structured memory (extract facts, discard prose)

## Decision Framework: Which Pattern When?

| Scenario | Recommended Pattern | Why |
|----------|---------------------|-----|
| Simple lookup/classification | Direct LLM call | No orchestration overhead needed |
| Multi-step task, clear subtasks | Planning (Plan-and-Execute) | Explicit structure reduces errors |
| Complex reasoning, audit trail needed | ReAct | Transparency for debugging |
| High-stakes outputs | Reflection | Quality >> cost |
| Code generation/execution | Dry-Run Harness | Safety critical |
| Multi-agent with loose coupling | Blackboard | Decoupled coordination |
| Multi-agent with diverse expertise | Meta-Controller | Explicit routing |
| Mixed simple/complex workload | Reflexive Agent | Cost optimization |
| Multi-step with model specialization | DAG + Multi-Model Routing | Right tool for each job |

## The Meta-Lesson

**Start simple.** Most teams over-engineer their first agent. A minimal loop with good termination logic beats a complex orchestration system that no one understands.

**Add patterns incrementally:**
1. Start with direct LLM calls
2. Add basic loop when you need iteration
3. Add ReAct when you need reasoning transparency
4. Add planning when subtask structure is clear
5. Add reflection when quality matters more than cost
6. Add multi-agent when single agent is overloaded

**Measure before optimizing:**
- Track token usage per task
- Measure success rate
- Log where agents get stuck
- Monitor cost trends

**Architecture beats intelligence.** A well-designed agent loop with a smaller model often outperforms a massive model with no orchestration.

Your agent is a system, not a prompt. Design it like one.

## Multi-Agent Coordination at Scale: The Convergence Problem

Most agent patterns assume a handful of cooperating agents. **The convergence problem emerges at N>50:** how do 100+ autonomous agents produce one coherent result when they work in parallel with incomplete information?

### Why Scale Changes Everything

**Pairwise conflicts grow O(N²).** With 5 agents, you have 10 potential interactions. With 100 agents, you have 4,950. Each interaction is a potential conflict: contradictory assumptions, incompatible interfaces, overlapping responsibilities, version drift.

**Partial completion becomes inevitable.** In a 100-agent build, some tasks will fail. Throwing away 83 successful outputs when 17 fail is unacceptable. Proceeding with gaps might be worse. The system needs typed debt propagation.

**Sequential coordination doesn't scale.** Forcing 100 agents to execute sequentially eliminates parallelism. But full parallelism creates race conditions, stale reads, and circular dependencies. The architecture needs dependency-aware parallel execution with explicit merge points.

### Four Convergence Failure Patterns

#### 1. Circular Dependencies

Agent A waits for Agent B's output. Agent B depends on Agent C. Agent C needs something from Agent A. The cycle creates deadlock.

**Detection at planning time:**

```python
from collections import defaultdict, deque

def detect_cycles(tasks: dict[str, list[str]]) -> list[str]:
    """
    tasks: {task_id: [dependency_id, ...]}
    Returns list of tasks involved in cycles.
    """
    graph = defaultdict(list)
    in_degree = defaultdict(int)
    
    for task_id, deps in tasks.items():
        in_degree[task_id] = len(deps)
        for dep in deps:
            graph[dep].append(task_id)
    
    # Kahn's algorithm for topological sort
    queue = deque([t for t in tasks if in_degree[t] == 0])
    processed = []
    
    while queue:
        task = queue.popleft()
        processed.append(task)
        for neighbor in graph[task]:
            in_degree[neighbor] -= 1
            if in_degree[neighbor] == 0:
                queue.append(neighbor)
    
    # Tasks with in_degree > 0 are in cycles
    return [t for t in tasks if in_degree[t] > 0]
```

**Resolution:** Break the cycle at planning time. Identify which dependency is weakest or can be approximated. The doc agent can generate initial docs without full API signatures, then refine them after code generation completes.

#### 2. Semantic Conflicts

Two agents produce contradictory outputs that are individually valid but incompatible when combined. Agent A assumes RESTful JSON APIs. Agent B builds gRPC services. Both satisfy their individual specifications. The system doesn't work.

**Prevention via global constraints:**

```python
from pydantic import BaseModel

class ArchitectureConstraints(BaseModel):
    """Global decisions that all agents must honor."""
    api_protocol: str  # "REST" | "gRPC" | "GraphQL"
    auth_scheme: str   # "JWT" | "OAuth2" | "API_key"
    data_format: str   # "JSON" | "Protocol_Buffers"
    error_handling: str  # "exceptions" | "result_types"

def validate_task_output(output: str, constraints: ArchitectureConstraints) -> bool:
    """
    LLM-based validation that agent output respects constraints.
    Returns True if compliant, False + explanation if not.
    """
    validation_prompt = f"""
    Check if this code respects these architecture constraints:
    
    Constraints:
    - API Protocol: {constraints.api_protocol}
    - Auth Scheme: {constraints.auth_scheme}
    - Data Format: {constraints.data_format}
    - Error Handling: {constraints.error_handling}
    
    Code:
    {output}
    
    Return JSON: {{"compliant": true/false, "violations": [...]}}
    """
    
    response = llm.generate(validation_prompt, response_format="json")
    result = json.loads(response)
    
    if not result["compliant"]:
        raise ValidationError(f"Architecture violations: {result['violations']}")
    
    return True
```

**Key insight:** Inject constraints as system-level context that agents cannot override. Make contradictions impossible by design, not detectable only at review.

#### 3. Version Drift

Agent N starts execution when agents 1-10 have completed, but agents 11-20 are still running. Agent N reads partial state—some outputs fresh, some stale, some missing. It builds on assumptions that will be invalidated when the remaining agents finish.

**Version tracking pattern:**

```python
from dataclasses import dataclass
from typing import Dict, Set
import time

@dataclass
class VersionedOutput:
    task_id: str
    content: str
    version: int
    timestamp: float

class VersionTracker:
    def __init__(self):
        self.outputs: Dict[str, VersionedOutput] = {}
        self.dependencies: Dict[str, Set[str]] = {}
    
    def publish(self, task_id: str, content: str):
        """Agent publishes output with version bump."""
        current = self.outputs.get(task_id)
        version = (current.version + 1) if current else 1
        
        self.outputs[task_id] = VersionedOutput(
            task_id=task_id,
            content=content,
            version=version,
            timestamp=time.time()
        )
    
    def consume(self, task_id: str, dependencies: list[str]) -> dict[str, str]:
        """
        Agent reads dependencies, recording versions consumed.
        Returns dict of {dep_id: content}.
        """
        self.dependencies[task_id] = {
            dep: self.outputs[dep].version 
            for dep in dependencies
        }
        return {dep: self.outputs[dep].content for dep in dependencies}
    
    def check_stale(self, task_id: str) -> bool:
        """
        Check if any dependencies have newer versions than when consumed.
        Returns True if re-execution needed.
        """
        if task_id not in self.dependencies:
            return False
        
        for dep_id, consumed_version in self.dependencies[task_id].items():
            current_version = self.outputs[dep_id].version
            if current_version > consumed_version:
                return True
        
        return False
```

**Resolution strategies:**
- **Gated level progression:** All agents at level N must complete before level N+1 starts (trades latency for consistency)
- **Optimistic execution with rollback:** Let level N+1 start, mark outputs as tentative, re-execute if upstream changes

#### 4. Partial Completion Debt

A 100-agent build runs. Eighty-three tasks succeed. Seventeen fail. Throwing away 83 successful outputs wastes compute. Proceeding with gaps ships broken software. The system needs typed debt propagation.

**Debt as first-class data structure:**

```python
from enum import Enum
from pydantic import BaseModel

class DebtSeverity(str, Enum):
    CRITICAL = "critical"  # Blocks all dependents
    HIGH = "high"         # Degrades functionality
    MEDIUM = "medium"     # Workarounds possible
    LOW = "low"          # Nice-to-have

class DebtItem(BaseModel):
    task_id: str
    description: str
    severity: DebtSeverity
    affected_tasks: list[str]
    workaround: str | None
    
class DebtRegistry:
    def __init__(self):
        self.debts: list[DebtItem] = []
    
    def record_failure(
        self, 
        task_id: str, 
        reason: str, 
        severity: DebtSeverity,
        dependents: list[str]
    ):
        """Record a failure as technical debt."""
        workaround = self._generate_workaround(task_id, reason, severity)
        
        self.debts.append(DebtItem(
            task_id=task_id,
            description=reason,
            severity=severity,
            affected_tasks=dependents,
            workaround=workaround
        ))
    
    def get_debt_context(self, task_id: str) -> str:
        """
        Return debt notes for a task's prompt.
        Downstream agents receive this as context.
        """
        relevant = [
            d for d in self.debts 
            if task_id in d.affected_tasks
        ]
        
        if not relevant:
            return ""
        
        return "\n".join([
            f"⚠️ Upstream failure ({d.severity}): {d.description}",
            f"   Suggested workaround: {d.workaround or 'None available'}"
            for d in relevant
        ])
    
    def _generate_workaround(
        self, 
        task_id: str, 
        reason: str, 
        severity: DebtSeverity
    ) -> str | None:
        """Use LLM to suggest workarounds for failed tasks."""
        if severity == DebtSeverity.CRITICAL:
            return None  # No workaround possible
        
        prompt = f"""
        Task '{task_id}' failed: {reason}
        
        Suggest a workaround for dependent tasks that need this output.
        Focus on graceful degradation, not full replacement.
        """
        
        return llm.generate(prompt, max_tokens=200)
```

When a dependent task starts, it receives debt context in its prompt. The agent knows what's missing and can adapt—use mock data, reduce scope, or skip optional features. This prevents cascading failures where one broken dependency blocks 50 downstream tasks.

### Merge Strategies: When Outputs Collide

Git worktrees solve the isolation problem: each agent works in a dedicated branch with zero lock contention. But isolation creates the merge problem. When 30 agents modify the same codebase in parallel, integration requires semantic understanding.

#### Strategy 1: LLM-Based Conflict Resolution

When two agents modify the same file, a merger agent uses the architecture spec and task context to make intent-aware decisions.

```python
from dataclasses import dataclass

@dataclass
class FileMerge:
    file_path: str
    version_a: str
    version_b: str
    architecture_spec: str
    task_a_goal: str
    task_b_goal: str

def llm_merge(conflict: FileMerge) -> str:
    """
    Use LLM to resolve semantic conflicts.
    Returns merged file content.
    """
    prompt = f"""
    Two agents modified the same file with different goals.
    
    Architecture context:
    {conflict.architecture_spec}
    
    Agent A goal: {conflict.task_a_goal}
    Agent A version:
    ```
    {conflict.version_a}
    ```
    
    Agent B goal: {conflict.task_b_goal}
    Agent B version:
    ```
    {conflict.version_b}
    ```
    
    Produce a semantically correct merge that satisfies both goals.
    If goals conflict, prioritize based on dependency order.
    """
    
    merged = llm.generate(prompt, max_tokens=4000)
    return merged
```

#### Strategy 2: CRDT-Style Convergence

For data structures that support commutative operations, use Conflict-free Replicated Data Types (CRDTs). Instead of merging final outputs, merge operation logs.

```python
class ConfigCRDT:
    """
    G-Counter CRDT for configuration values.
    Agents can increment values; max value wins.
    """
    def __init__(self):
        self.values: dict[str, dict[str, int]] = {}
    
    def set(self, key: str, value: int, agent_id: str):
        """Agent sets a value (increment-only)."""
        if key not in self.values:
            self.values[key] = {}
        self.values[key][agent_id] = max(
            value, 
            self.values[key].get(agent_id, 0)
        )
    
    def get(self, key: str) -> int:
        """Get converged value (max across all agents)."""
        if key not in self.values:
            return 0
        return max(self.values[key].values())
    
    def merge(self, other: 'ConfigCRDT'):
        """Merge another CRDT instance (commutative)."""
        for key, agents in other.values.items():
            if key not in self.values:
                self.values[key] = {}
            for agent_id, value in agents.items():
                self.values[key][agent_id] = max(
                    value,
                    self.values[key].get(agent_id, 0)
                )

# Usage across agents
config = ConfigCRDT()
config.set("max_retries", 5, agent_id="agent_a")
config.set("max_retries", 3, agent_id="agent_b")
print(config.get("max_retries"))  # 5 (max wins)
```

CRDTs work when operations are commutative and associative. For general code merging, LLM-based resolution is more flexible.

#### Strategy 3: Last-Write-Wins with Review Gate

Simplest approach: later agents overwrite earlier ones. Fast, deterministic, wrong. An agent completing at T+10 minutes shouldn't automatically override an agent that finished at T+5 just because of timing.

**Improvement:** Last-write-wins with mandatory review. Every overwrite triggers a review task that validates the new version doesn't break existing functionality.

### Production Convergence Architecture

Putting it all together:

```python
class MultiAgentOrchestrator:
    def __init__(self, architecture_constraints):
        self.constraints = architecture_constraints
        self.version_tracker = VersionTracker()
        self.debt_registry = DebtRegistry()
        self.results = {}
    
    async def execute_dag(self, tasks: dict[str, Task]):
        """
        Execute tasks in dependency order with convergence guarantees.
        """
        # 1. Validate DAG (detect cycles)
        cycles = detect_cycles({t.id: t.dependencies for t in tasks.values()})
        if cycles:
            raise ValueError(f"Circular dependencies: {cycles}")
        
        # 2. Topological sort for execution order
        levels = self._compute_levels(tasks)
        
        # 3. Execute level by level
        for level_tasks in levels:
            # Parallel execution within level
            results = await asyncio.gather(*[
                self._execute_task(task) 
                for task in level_tasks
            ], return_exceptions=True)
            
            # Record successes and failures
            for task, result in zip(level_tasks, results):
                if isinstance(result, Exception):
                    self._handle_failure(task, result)
                else:
                    self.version_tracker.publish(task.id, result)
                    self.results[task.id] = result
        
        # 4. Merge outputs
        final_result = self._merge_results()
        
        # 5. Validation pass
        self._validate_convergence(final_result)
        
        return final_result
    
    def _handle_failure(self, task: Task, error: Exception):
        """Record failure as debt with suggested workarounds."""
        severity = self._assess_severity(task, error)
        dependents = self._get_dependents(task.id)
        
        self.debt_registry.record_failure(
            task_id=task.id,
            reason=str(error),
            severity=severity,
            dependents=dependents
        )
    
    async def _execute_task(self, task: Task) -> str:
        """Execute a single task with full context."""
        # Get dependency outputs
        dep_outputs = self.version_tracker.consume(
            task.id, 
            task.dependencies
        )
        
        # Get debt context if any upstream failures
        debt_context = self.debt_registry.get_debt_context(task.id)
        
        # Build task prompt with constraints + dependencies + debt
        prompt = self._build_task_prompt(
            task, 
            dep_outputs, 
            debt_context,
            self.constraints
        )
        
        # Execute
        result = await task.agent.run(prompt)
        
        # Validate against architecture constraints
        validate_task_output(result, self.constraints)
        
        return result
```

**Key properties:**
- **Cycle detection** at planning time (fail fast)
- **Level-based execution** (all level N completes before level N+1 starts)
- **Version tracking** (detect stale reads)
- **Debt propagation** (graceful degradation on partial failures)
- **Architecture validation** (prevent semantic conflicts)

### When to Use Convergence Patterns

**You DON'T need these patterns if:**
- <10 agents total
- Agents work on disjoint outputs (no merge needed)
- Sequential execution is acceptable
- Manual review catches conflicts

**You DO need these patterns if:**
- 50+ agents in parallel
- Shared codebase or overlapping domains
- Partial completion is acceptable (can't abort on first failure)
- Dependency levels >3 (complex DAG)
- Cost of merge conflicts > cost of prevention infrastructure

**The meta-lesson:** Convergence patterns are the multi-agent equivalent of distributed systems engineering. The O(N²) interaction problem is real. Treat it like distributed consensus, not prompt engineering.

---

**Next:** [Multi-Agent Systems](multi-agent.md) *(coming soon)*
**Related:** [Memory Systems](memory-systems.md) | [Tool Use](tool-use.md) *(planned)*
