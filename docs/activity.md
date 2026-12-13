# Activity events → MY

KR-perf sends significant, user-initiated actions to `POST /api/v1/activity`.
The writer token is a separate MY Bearer token with only `activity:write`.
MY determines the `source` from the token name (`KR-perf`); KR-perf does not
send a `source` field.

## Events

| Module | Actions |
|---|---|
| `access` | `session.login` |
| `projects` | `project.created`, `project.settings_updated`, `project.deleted`, `project.update_logged`, `project.update_removed`, `project.private_notes_updated` |
| `reports` | `report.link_enabled`, `report.link_disabled`, `report.link_regenerated` |
| `campaigns` | `budget.changed`, `budget.payment_added`, `budget.payment_updated`, `budget.payment_deleted`, `integration.connected`, `integration.settings_updated`, `integration.disconnected`, `integration.tested`, `data.refresh_requested`, `data.imported`, `data.manually_entered`, `report.exported` |
| `leads` | `lead_sources.settings_updated`, `lead.field_mapping_updated`, `lead.test_push` |
| `tasks` | `task.created`, `task.updated`, `task.status_changed`, `task.assigned`, `task.unassigned`, `task.deleted` |
| `seo` | `seo.keywords_added`, `seo.settings_updated`, `seo.keyword_removed`, `seo.check_requested`, `seo.positions_imported` |
| `geo` | `geo.prompts_added`, `geo.settings_updated`, `geo.prompt_removed`, `geo.check_requested` |
| `settings` | `settings.updated`, `settings.tested` |
| `team` | `team.role_changed` |
| `chats` | `conversation.message_sent`, `conversation.reply_sent` |

## Privacy and delivery

- `actor_user_id` comes only from the authenticated Mattermost session.
- Events contain action/object identifiers and short labels, not form payloads.
- Chat events record only that a message was sent and the channel ID; message
  text, attachments, email, secrets, credentials, and passwords are excluded.
- Page opens, hover, typing, idle time, and automatic background syncs are not
  logged as employee work.
- Events are queued in `my_activity_outbox` until MY accepts them. Retries reuse
  the same `event_id`; accepted events are removed from the local outbox.
- Set `MY_ACTIVITY_TOKEN` in server secret storage. Do not reuse
  `KF_MY_API_KEY` or expose the activity token to the browser.
