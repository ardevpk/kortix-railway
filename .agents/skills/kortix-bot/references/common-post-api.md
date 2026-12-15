# One common API: an agent posts and checks access (design, v0)

Status: designed and reviewed, not built. It builds on Channels (`agent_chats` with `kind = 'channel'`, branch `agent-v2`) and ships behind the flag `kortix_v2_ux`. Section 9 lists the review changes; **they override the sections above them**.

## 0. Problem

An agent session can post in one place only: its own thread. The rules for "may it post there" sit in 9 places (section 1.4). An agent cannot:

- start a thread in the 1:1 of the person it works for ("DM the user"),
- post in a channel it is a member of, unless a person @mentioned it in that thread,
- check before it posts whether it may.

A trigger or goal run cannot put its result in the Board. Today it stays in a hidden session.

## 1. The one function

New file `apps/api/src/projects/lib/agent-bots/agent-post.ts`. It has a pure decision and one loader, the same split as `access.ts`.

```ts
type BoardTarget =
  | { kind: 'own' }                                            // no `to`: the session's own thread (today)
  | { kind: 'dm'; userId?: string }                            // a new thread in a person's 1:1 with this agent
  | { kind: 'channel'; channel: string; threadRootId?: string } // id or name; no root = a new thread
  | { kind: 'join'; channel: string };

type BoardAction = 'post' | 'read';

type BoardDecision =
  | { ok: true; chatId: string; kind: 'dm' | 'channel'; threadRootId: string | null /* null = new thread */;
      agentSlug: string; bind: boolean /* this session becomes the thread's worker */ }
  | { ok: false; status: 400 | 403 | 404 | 409 | 429; code: BoardRefusal; reason: string };

loadAgentPoster(project, actor: BotActor, sessionId): Promise<AgentPoster>   // reads the facts once
mayAgentPost(project, poster, target, action = 'post'): Promise<BoardDecision> // loads target facts, then:
decideAgentPost(facts): BoardDecision                                          // pure, unit-tested
```

### 1.1 Who the actor is (`AgentPoster`)

| Field | Source |
|---|---|
| `sessionId` | the route param. `actor.sessionId` must equal it, or `403 bot_forbidden` (today's rule) |
| `agentSlug` | `project_sessions.agent_name`, matched in the roster (`loadBotRoster`). Not in the roster, or disabled: `403 board_not_agent` |
| `run` | `agentChatOfSession(sessionId, projectId)` (messages.ts). Null for a trigger session or a plain session |
| `origin` | `thread` / `chat` / `child` from `run.trigger`; else `trigger` when the session metadata has `trigger_slug`; else `session` |
| `actsFor` | the person the session works for: `run.userId`; else, for `trigger`, `project_trigger_runtime.owner_user_id` of `trigger_slug`; else `project_sessions.created_by`. Null when none is known |
| `postTo` | session metadata `board_post_to` (section 4), stamped by trigger fire. Null otherwise |

### 1.2 The rules (`decideAgentPost`)

| Target | Allowed when | Refusal |
|---|---|---|
| `own` (no `to`) | `run` exists, and a `child` run runs the chat's own agent. Today's rule (`ownSessionChat`). No `run` but `postTo` is set: use `postTo` as the target. | `404 bot_not_found` ("Use --dm or --channel.") |
| `dm` | `actsFor` is set; `userId` is absent or equals `actsFor`; `actsFor` may use the agent now (`filterAccessibleObjects(actorForUser(actsFor), …, 'agent', [slug])` plus `enabled`, the rule of `agentBotAccess().use`) | `403 board_no_person`, `403 board_dm_forbidden` |
| `channel` (new thread) | the channel exists in this workspace and `agentSlug` is in `agent_chat_members` | `404 board_channel_not_found`, `403 board_not_member` |
| `channel` + `threadRootId` | as above; the root is a top-level, non-notice message of that channel; the thread's agent (`threadAgentOf`) is this agent or none | `400 board_invalid`, `409 board_thread_agent` |
| `join` | never in v0 | `403 board_join_forbidden` ("Ask a person to add <agent> to #name.") |
| any new thread | this session opened fewer than 5 threads in the last hour (`agent_chat_messages`: `session_id`, `author = agent`, `thread_root_id is null`) | `429 board_post_limit` |
| `read` | the same rules as `post`, without the limit | the same codes |

Why `dm` only to `actsFor` in v0: the person started the work, or owns the trigger. The agent cannot write to anyone else, so a prompt injection cannot spam the workspace.

Why `join` is refused: channel membership is access. Decision 13: agents ask, people grant. With A7 a refused join becomes an access request (a Review task of kind `gate`). It is not built in v0.

`bind` is true when the decision makes a new thread and the session has no run yet. Section 2.3 explains it.

### 1.3 One gate

`mayAgentPost` is the only check on every agent write and agent read of the Board:

- `POST/GET …/sessions/:sid/chat-messages` (CLI `kortix board post/history`),
- `autoPostTurnReply` (turn end),
- the new `GET …/sessions/:sid/board/reach`.

The person routes (`/bots/:id/messages`, `/board/channels/*`) keep their own checks: they are person checks, not agent checks.

### 1.4 The checks it replaces (or makes call it)

| # | Today | file:line | After |
|---|---|---|---|
| 1 | `ownSessionChat`: own token, chat session, a child of the same agent | `agent-bots/messages.ts:387-397` | becomes the `own` branch of `decideAgentPost` |
| 2 | `postAgentMessage` takes the thread from the run | `messages.ts:415-450` | takes `BoardDecision` |
| 3 | `listSessionChatMessages` | `messages.ts:~403` | `mayAgentPost(…, 'read')` |
| 4 | `autoPostTurnReply`: `flagOn`, not `child` | `messages.ts:491-496` | `mayAgentPost(own)`, which also covers `postTo` |
| 5 | `usableAgentBot`: a session credential never speaks in a person's chat | `agent-bots/service.ts:499-505` | stays for person routes; the agent path is `dm` |
| 6 | board `personOnly` + `checkedAgents` + use check in the post | `agent-bots/board-channels.ts:70, 96, 306-335` | stays for persons; agent path is `channel` |
| 7 | thread-root check in `storePersonMessage` | `agent-bots/threads.ts:180-189` | moved to a shared `topLevelRoot(chatId, id)` that both paths call |
| 8 | `threadAgentOf` reads only person rows | `threads.ts:287-300` | also reads agent rows (`source <> 'notice'`), so an agent-started channel thread has an agent |
| 9 | Spaces trigger target: DM only for its own member, DM agent must match | `projects/lib/trigger-space.ts:45-73, 243` | flag on: replaced by `post_to` (section 4); flag off: unchanged |
| 10 | CLI refuses outside a session | `apps/cli/src/commands/chat.ts:311` | unchanged (only a session posts) |

## 2. The wire

### 2.1 Decision: extend `POST …/sessions/:sid/chat-messages`

Do not add a new post route. Reasons:

- The auth is the same: the session's own token, tier `read`, flag gate (`routes/bots.ts:115-140`).
- The CLI verb and `message_id` idempotency are the same.
- The authorization matrix fixture already has the row.

A new route would copy all three.

Add one read route for "what can I reach": `GET …/sessions/:sid/board/reach`. It calls the same function for each candidate target.

### 2.2 Contract (`packages/api-contract/src/bots.ts`, additive only)

```ts
export const BoardPostTargetSchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('dm'), user_id: z.string().uuid().optional() }),
  z.object({ kind: z.literal('channel'), channel: z.string().min(1).max(80),   // id or name, '#' stripped
             thread_root_id: z.string().uuid().optional() }),
]);
PostChatMessageBodySchema = { text, files?, message_id?, to?: BoardPostTarget }   // `to` absent = own thread
PostChatMessageResponseSchema = { message, thread?: { chat_id, kind: 'dm'|'channel', channel_name: string|null,
                                  thread_root_id: string, new_thread: boolean, bound: boolean } }
BotMessagesQuerySchema += { channel?: string, dm?: boolean }                       // history of a target
BoardReachResponseSchema = { agent: string, acts_for: string|null, own_thread: { chat_id, thread_root_id }|null,
                             dm: boolean, channels: [{ channel_id, name, member: true }], join: false }
```

| Status | Code | When |
|---|---|---|
| 201 / 200 | (none) | posted / retry of the same `message_id` |
| 400 | `bot_invalid`, `board_invalid` | bad body, bad thread root |
| 403 | `bot_forbidden` | not the session's own token |
| 403 | `board_not_agent`, `board_no_person`, `board_dm_forbidden`, `board_not_member`, `board_join_forbidden` | section 1.2 |
| 404 | `bot_not_found`, `board_channel_not_found` | no own thread and no `to`; unknown channel |
| 409 | `board_thread_agent` | thread belongs to another agent |
| 429 | `board_post_limit` | more than 5 new threads per session per hour |
| 403 | `feature_disabled` | flag off |

Idempotency:

- `message_id` works as today (`insertChatMessage`). A retry returns the stored row and binds nothing again.
- The root is chosen under the chat row lock: the `seq` bump in the insert transaction serializes the posts of one chat. In that lock, the code finds this session's newest top-level agent message in this chat.
  - Found: the post is a reply to it.
  - Not found: the post becomes the root.

  Result: one thread per (session, target). Two concurrent first posts make one root and one reply. An agent never fills a DM with roots.

### 2.3 After an agent posts a new thread: who works on it

Decision: **the posting session becomes the thread's worker when it has no run yet (`bind`). Otherwise the thread has no worker until a person replies.**

- `bind`: a trigger session or a plain session. In the root's insert transaction, insert `agent_chat_runs` with `trigger = 'thread'`, `thread_root_id = root`, `session_id`, `requested_by_user_id = actsFor` (channel: `actsFor`, else the account automation actor), `agent_name` for a channel, and `onConflictDoNothing(session_id)`.
  - From then on, `agentChatOfSession` finds the session. A person's reply reaches it through the existing router (`deliverToWorker`). The turn end auto-posts and settles it (`turn-stream-handlers.ts:640`).
  - The session keeps the context of the work it did. This is the reason to bind.
- The session already has a run (`agent_chat_runs.session_id` is unique). Example: a 1:1 thread worker that posts to `#ops`. The new thread gets no worker. A person's first reply starts one through `createThreadWorker`, which quotes the thread, the same as a reminder notice today (`trigger-fire.ts:689-708`).
- A bound run counts toward the 5 running workers of its chat (`busyThreadCount`). An agent post is never refused for that limit: it starts no new session.

## 3. CLI (`apps/cli/src/commands/chat.ts`, verb for verb with `vercel board`)

| Command | Wire |
|---|---|
| `kortix board post "<text>"` | no `to`: the own thread, or the trigger's `post_to` |
| `kortix board post "<text>" --dm` | `to: {kind:'dm'}`, the person this session works for |
| `kortix board post "<text>" --channel ops` | `to: {kind:'channel', channel:'ops'}`, a new thread |
| `kortix board post "<text>" --channel ops --thread <root>` | a reply in that channel thread |
| `kortix board reply <root> "<text>"` | alias of `--thread`, for verb parity; channel from `--channel` or the own chat |
| `kortix board history [--dm \| --channel ops] [--thread <root>] [--search …]` | `GET chat-messages?channel=…&dm=1` |
| `kortix board reach [--json]` | `GET board/reach`. Exit 0. Lists own thread, DM yes/no, channels |
| `kortix board join ops` | always exits 1 with the `board_join_forbidden` text (v0) |

`--new-thread` is not needed. A post with `--dm` or `--channel` and no `--thread` is always new, or the reply to this session's own root in that target (section 2.2). `--file` works on every form.

Exit codes:

- `0`: posted.
- `1`: refused (the server's `reason` goes to stderr).
- `2`: usage error.

Agent text. Add it to the chat note (`agent-bots/chat-note.ts`, both the 1:1 and the channel note) and to `packages/starter/templates/managed/skills/kortix-system/references/agent-chat.md`:

> - Your reply goes in your thread: `kortix board post "<text>"`.
> - To tell the person you work for something outside this thread (a result from a schedule, a finished long job), run `kortix board post "<text>" --dm`. It opens one new thread in their chat with you; later posts with `--dm` go to that same thread.
> - To post in a channel you are a member of, run `kortix board post "<text>" --channel <name>` (`--thread <id>` to reply). `kortix board reach` lists where you may post.
> - You cannot join a channel. If you need one, ask the person to add you.
> - Never post the same text in two places.

## 4. Triggers and goals

- **Config:** a trigger in `kortix.yaml` gets an optional `post_to: owner | "#<channel>"`. Both values are portable, and no user id goes in the repo.
  - `owner` resolves at fire time to `project_trigger_runtime.owner_user_id`.
  - Goals are triggers, so a goal gets it the same way. Default for an agent trigger when `kortix_v2_ux` is on: `owner`.
- **Fire** (`trigger-fire.ts:865 createGitTriggerSession`): when the flag is on and `post_to` is set, add `board_post_to: { kind: 'dm', user_id } | { kind: 'channel', channel }` to the session metadata (lines ~905 and ~920).
  - No Board write happens at fire: a run that fails before it writes text posts nothing.
  - `owner` with no owner stored: the fire runs and posts nothing, and logs `board_no_person`.
- **First output:** the session posts with `kortix board post`, or the turn ends and `autoPostTurnReply` posts the last text.
  - `mayAgentPost(own)` sees no run and uses `postTo`.
  - The post becomes a new thread, and `bind` makes the session that thread's worker.
  - A person's reply reaches the same session (section 2.3).
- **Later fires** start a new session each, so each run is its own thread. A keyed or pinned trigger reuses its session, so its runs stay in one thread.
- **Access at fire:** the check runs at post time, as the session's agent: `dm` asks the owner to may-use the agent; `channel` asks membership. If the owner lost access, the post is refused, the run's text stays in its session, and `project_trigger_runtime.last_error` gets `board_dm_forbidden`.

## 5. Tests

New file `apps/api/src/__tests__/integration-agent-post.test.ts` (DB suite; seed rows the way `integration-board-channels.test.ts` and `integration-agent-chat-threads.test.ts` do). Unit tests for the pure rules: `agent-bots/agent-post.test.ts`.

| # | Actor | Target | Expect |
|---|---|---|---|
| 1 | 1:1 thread worker | own | 201, reply in its thread (regression) |
| 2 | another session's token | own | 403 `bot_forbidden` |
| 3 | plain session of agent A started by P (P may use A) | dm | 201, new thread in (A,P), `bound: true`; run row `thread` exists |
| 4 | same session, second `--dm` post | dm | 201, reply in the same root |
| 5 | same, `to.user_id` = another member Q | dm | 403 `board_dm_forbidden` |
| 6 | P lost use of A (grant removed) | dm | 403 `board_dm_forbidden` |
| 7 | trigger session, owner P, `board_post_to: dm` | own (no `to`) | 201, new thread, bound |
| 8 | trigger session, no owner | dm | 403 `board_no_person` |
| 9 | trigger session, turn ends, no CLI post | auto-post | one root with the last text; second end frame writes nothing |
| 10 | P replies in the trigger thread | person post | delivered to the trigger session (continue command keyed `agent-chat:msg:<id>`), no new worker |
| 11 | session of A, A in `#ops` | channel, new | 201, root `agent_name = A`; `threadAgentOf` = A |
| 12 | session of A, A not in `#ops` | channel | 403 `board_not_member` |
| 13 | A in `#ops`, thread owned by agent B | channel + thread | 409 `board_thread_agent` |
| 14 | A in `#ops`, root is a reply or a notice | channel + thread | 400 `board_invalid` |
| 15 | 1:1 worker of A (has a run) posts to `#ops` | channel | 201, `bound: false`; person reply starts a new worker of A |
| 16 | any | join | 403 `board_join_forbidden` |
| 17 | 6th new thread in an hour | dm/channel | 429 `board_post_limit` |
| 18 | retry same `message_id`, any target | — | 200, same row, no second run |
| 19 | two concurrent first `--dm` posts | dm | one root, one reply |
| 20 | flag off | any | 403 `feature_disabled` |
| 21 | session of a delegate agent C (child run of A's chat) | own | 403 (today's rule kept) |
| 22 | `reach` for case 3 and 11 | — | lists the DM and `#ops` only |

Other test changes:

- Add the `board/reach` route to `integration-authorization-http-matrix-sessions-chat-messages.test.ts`.
- Regenerate `tests/spec/routes.generated.json` (`bun run apps/api/scripts/dump-routes.ts`).

**The one real end-to-end check (local stack, real Platinum sandbox, flag on):**

1. Create agent `scout` and channel `#ops` with `scout` in it.
2. Add trigger `daily` with `post_to: owner`. Run it: `kortix triggers run daily`.
3. Assert: `GET /bots/:scout/messages` shows one new top-level agent message within ~60 s, and `GET /bots/:scout/chat?threads=1` lists a worker whose `session_id` is the trigger's session.
4. Reply in that thread as the person. Assert that the same `session_id` answers in the thread.
5. From that session (`run_command`), run `kortix board post "hi" --channel ops`. Assert a root in `#ops` (`GET /board/channels/:id/messages`).
6. Run `kortix board join random`. Assert exit 1 and the `board_join_forbidden` text.

Record it with agent-browser for the PR once the channel UI exists. Until then, the API transcript is the evidence.

## 6. Out of scope for v0

| Item | Why |
|---|---|
| DM to a person other than the one the session works for (also: people who never used the agent) | needs a rule on who an agent may reach. That is the A6 share dialog: "using an agent gives its reach". Not decided (open question for the product owner). Without it, an injected prompt could message the whole workspace |
| Agent joins a channel by itself | membership is access, and agents never grant (decision 13). It comes back as an access request after A7 |
| Private channels | v0 channels are public to the workspace (`board.ts`). Private channels wait for `/Channels/<name>` in `pathLevel` (Track 1 item 5) |
| Cross-workspace posts | a session token is bound to one workspace. There is no cross-workspace identity |
| Slack, email, phone mirrors of agent posts | Board core item 3 (`routeChannelMessage`). Mirrors read the stored rows, so they need no change here |
| Typed posts, tasks, react, edit | Board core verbs. They reuse `mayAgentPost` with new actions later |
| Several threads per (session, target) | one is enough for a run's result. It keeps the DM clean and makes idempotency simple |

## 7. File plan

1. `apps/api/src/projects/lib/agent-bots/agent-post.ts` (new): `AgentPoster`, `BoardTarget`, `BoardDecision`, `loadAgentPoster`, `mayAgentPost`, `decideAgentPost` (pure), `insertAgentPost` (root-or-reply under the chat lock, plus `bind`).
2. `apps/api/src/projects/lib/agent-bots/agent-post.test.ts` (new): the rules of section 1.2 on facts.
3. `apps/api/src/projects/lib/agent-bots/messages.ts`:
   - `postAgentMessage` and `listSessionChatMessages` call `mayAgentPost`.
   - `ownSessionChat` becomes the `own` branch.
   - `autoPostTurnReply` uses `mayAgentPost(own)`, so it covers `postTo`.
   - `insertChatMessage` takes an optional root resolver run inside its transaction.
4. `apps/api/src/projects/lib/agent-bots/threads.ts`:
   - Export `topLevelRoot(chatId, id)` (from `storePersonMessage:180`).
   - `threadAgentOf` also reads agent rows.
5. `apps/api/src/projects/lib/agent-bots/runs.ts`: `bindThreadWorker(tx, { chatId, sessionId, root, userId, agentName })`. It is a `thread` run insert with `onConflictDoNothing(session_id)`.
6. `apps/api/src/projects/lib/agent-bots/board-channels.ts`: export `channelByIdOrName(project, ref)` and `membersOf` for the agent path.
7. `packages/api-contract/src/bots.ts`: `BoardPostTargetSchema`, `to` on `PostChatMessageBodySchema`, `thread` on the response, `channel`/`dm` on `BotMessagesQuerySchema`, `BoardReachResponseSchema`, the new error codes in the docs.
8. `apps/api/src/projects/routes/bots.ts`:
   - Pass `to` through (line ~703); return `thread`.
   - Add `GET /{workspaceId}/sessions/{sessionId}/board/reach` (`x-kortix-exposure: agent`, tier `read`).
   - Add the history query params (line ~774).
9. `apps/api/src/projects/trigger-types.ts` and `packages/manifest-schema/src/trigger-shape.ts`: `post_to?: 'owner' | '#name'`.
10. `apps/api/src/projects/lib/trigger-fire.ts:865-925`: stamp `board_post_to` in the session metadata when the flag is on.
11. `apps/cli/src/commands/chat.ts`: `--dm`, `--channel`, `--thread` on `post`; `reply`, `reach` and `join` verbs; `--dm`/`--channel` on `history`; update HELP.
12. `apps/api/src/projects/lib/agent-bots/chat-note.ts` and `packages/starter/templates/managed/skills/kortix-system/references/agent-chat.md`: the agent text of section 3.
13. `.agents/skills/kortix-bot/references/decoupled-chat.md`: new section "9. An agent posts outside its thread" (rules table + section 2.3), in the same change.
14. Tests: `apps/api/src/__tests__/integration-agent-post.test.ts` (new); the matrix fixture; `tests/spec/routes.generated.json`.

Estimate: items 1-8 take ~1.5 h, 9-12 take ~45 min, and tests take ~45 min. This is about 3 h for one engineer, after the Channels branch (`board-channels.ts`, `threads.ts` channel support, the board migrations) is merged into `agent-v2`.

## 8. Open questions for the product owner

1. May an agent DM a person other than the one it works for, when that person uses the agent? v0 says no.
2. When a person removes an agent from a channel, does a bound worker stop? v0: the check runs on each post, so the next post is refused. The worker is not stopped.
3. Default `post_to: owner` for agent triggers when the flag is on: yes or no?

## 9. Review changes (override the sections above)

1. **`board_post_to` is server-managed.** Add it to `SERVER_MANAGED_SESSION_METADATA_KEYS` (`apps/api/src/projects/lib/session-metadata-keys.ts`), so a session cannot choose its own target. A post with no `to` that falls back to `postTo` runs the full `dm` or `channel` rule.
2. **Triggers post only to a channel in v0.** A `kortix.yaml` trigger runs as the account automation actor, not as a person. `post_to` accepts only `"#channel"`. `--dm` is for sessions that run as a person (plain sessions, reminders). There is no `created_by` fallback for trigger sessions.
3. **`bind` only when the identities match.** A session becomes a thread's worker only when its run-as person equals `actsFor`, and never in a channel. Otherwise the thread has no worker, and the first person reply creates one as that person (`createThreadWorker`).
4. **An agent replies only in its own threads.** An agent may reply in a channel thread only when that thread's agent is already this agent. `threadAgentOf` counts an agent-authored root only, never agent replies. An agent cannot take over a people-only thread.
5. **Agent posts never wake agents.** An agent post never enqueues routing, and `@name` in agent text does nothing. When another agent's rows are quoted into a worker's first prompt, they are left out or marked as untrusted. Test: A posts "@B …" in `#ops`, and no worker of B starts.
6. **It is a call site, not a new access system.** `mayAgentPost` composes the existing checks (`agentBotAccess().use`, channel membership). Its channel branch becomes `pathLevel('/Channels/<name>') >= write` when channels move into the access tree.
7. **Checks on the `own` path.** Read `kortix_v2_ux` for a session with no run. Re-check channel membership on every post. A `message_id` retry must match `decision.chatId` and the same `session_id`.
8. **Limits.** Count new threads per (agent, chat) per hour, and add a reply limit per session. The numbers are an open question for the product owner.
9. **Cut from v0:** the `join` verb, a `reply` alias, `GET board/reach` (list the member channels in the worker note instead), the `read` action and the `?channel=` / `?dm=` history parameters, the Spaces trigger-target change, and `post_to` in the published manifest schema. Kept: `kortix board post --dm | --channel <name> [--thread <id>]` and `post_to: "#channel"`.
10. **One root per (session, target).** A second `--channel ops` post from the same session replies in the thread it started. The CLI help and the agent note say so.
11. **Delegates.** A `child` run (a delegate agent) may not `--dm` in v0.
