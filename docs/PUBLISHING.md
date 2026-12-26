# Immediate and scheduled publishing

## Try it locally

Run `make setup` and `make up-full`. Sign in at [AD. Publish](http://127.0.0.1:5173), open **Accounts**, connect the demo Facebook provider and choose Studio Journal and Field Notes. No external post is made in mock mode.

1. Select **Compose**, choose Pages and write a message. A draft may be saved without a Page.
2. Optionally add a link or one still image. The preview shows the first selected Page and approximates the post. Facebook determines the final rendering.
3. Select **Save draft**. Use **Posts → Drafts** to edit or delete it.
4. Select **Publish now** and review the target names in the confirmation. Each Page gets an independent result. Use **Posts → Publication history** to review previous attempts.
5. If a response is lost, refresh the results and inspect the destination Page before starting another post. Creating a new draft creates a separate publishing operation.

The UI filters the posts loaded so far. Use **Load more** to fetch older records. Needs attention includes failed, partially published and unconfirmed posts.

## Scheduling

Use **Schedule for later** and choose a future time in the displayed browser timezone. The browser converts the selected local time to UTC. Saving a draft leaves it unscheduled. The monthly calendar shows upcoming and overdue posts waiting for delivery. Select a day to filter, or refresh the month to see current changes.

A schedule covers every selected Page. Rescheduling and cancellation require the current generation from the calendar. They return 409 if another edit won or any worker has already claimed a target. Cancellation preserves the submitted snapshot and history. Create a new draft to publish different content.

Before upgrading, review outstanding pending and queued jobs with the deployment owner. Stop old workers before enabling schedules. The migration puts all unclaimed jobs into the outbox. Use the same database, broker, Firebase project and provider mode for each deployment. Downgrade refuses to discard scheduling data.

## Limits and storage

The API accepts up to 60,000 characters, five distinct Page IDs and a single HTTP(S) link or a still PNG or JPEG. Input and normalized file sizes are limited to 8 MiB, with a 25-megapixel ceiling. These application limits do not guarantee that Facebook accepts the content. The API decodes images, applies EXIF orientation and re-encodes without retaining the original metadata. Use a request body limit at the deployment proxy because multipart parsing can spool data before application validation.

Storage objects are private. Authenticated workspace members with owner access can preview media. Media reference counts are updated with draft mutations. A referenced object cannot be deleted. The web client attempts cleanup after draft deletion or replacement. Interrupted uploads or cleanup can leave unused objects. Inspect zero-reference metadata and use the authorized DELETE endpoint to remove unused images. There is no automated sweeper.

## API

All paths below are relative to /api/v1/workspaces/{workspace_id}. Use a Firebase bearer token. See /docs for request models.

| Request | Result |
| --- | --- |
| POST /posts | Create a revision 1 draft |
| GET /posts, GET /posts/{id} | List or read posts |
| PATCH /posts/{id} | Apply supplied fields with the current revision |
| DELETE /posts/{id}?revision=1 | Delete a matching draft |
| POST /media | Multipart upload using the file field |
| GET /media/{id}, DELETE /media/{id} | Private preview or removal |
| POST /posts/{id}/publish | Submit the saved revision with `{"revision":1}`. HTTP 202 returns post_id, status and publications with job_id per Page |
| POST /posts/{id}/publish | Add `scheduled_at` with an explicit UTC offset to the revision for scheduled delivery |
| GET /calendar?start=...&end=... | Timezone-aware start inclusive and end exclusive, up to 43 days |
| PATCH /posts/{id}/schedule | Send generation and a new future scheduled_at |
| POST /posts/{id}/cancel | Send generation to cancel all Pages |
| GET /jobs/{job_id} | Execution status, attempt count, timestamps and result |
| GET /jobs/{job_id}/attempts | Worker and outcome per attempt |
| GET /jobs/{job_id}/history | Ordered execution events |
| GET /posts/{id}/publications | Per-target outcomes |
| GET /publications, GET /publications/{id} | Publication history and detail |

List endpoints return items and next_cursor. Pass the cursor back as cursor with a limit of 1–50. Each publication stores a content snapshot, target identity, status, timestamps and provider identifier when available.

## Failure semantics

A single atomic Firestore batch checks the saved draft update time, reserves its revision and creates all per-Page records. If a competing edit wins, the publish request returns 409 without contacting the provider. Concurrent or repeated submissions of that same revision read existing outcomes. Only a worker holding the database claim calls the provider. A stale revision is rejected. After submission the post becomes immutable. Duplicate suppression does not extend to newly created drafts.

Workers may process different Pages concurrently. The results screen refreshes every two seconds for up to 30 polls. Expand a job for execution history. A confirmed rejection is failed. A timeout, server failure, or missing success identifier is unknown. Unknown takes precedence over partial success in the aggregate status. A mixed success and confirmed rejection is partially_published. Each target retains its own result. Only safe failures qualify for automatic retry.

PostgreSQL must commit all Page jobs before acceptance. Firestore and PostgreSQL have separate transactions. After a 503 or interrupted submission, resubmit the same saved revision and original scheduled time to complete registration or redispatch pending jobs. Older publications without a job ID remain read-only.

After a broker outage, restore Redis and check that the scheduler is running. It automatically redispatches unclaimed jobs. For manual dispatch of a due pending job, run the command below from the repository root with its UUID. For a terminal job the same command repairs the Firestore publication and aggregate post status from the recorded outcome. Use the matching deployment and Firebase configuration. The example targets the local emulator stack.

```sh
docker compose --env-file .env --env-file apps/api/.env -f infra/docker-compose.yml exec worker python -m publish.worker JOB_UUID
```

Expired worker claims are recovered automatically. The command refuses queued and running states. Check the worker logs and destination Page before taking further action. An unknown result requires manual review. The results endpoint can read committed outcomes during a Firestore projection failure, while lists may remain stale until repair.

## Recovery controls

Open a Page result and expand its job history. A retryable failure shows its next attempt time. The default automatic budget is five attempts, with exponential delay and jitter. Explicit 429 rejections respect numeric Retry-After delays. Preparation failures can retry. Credentials and permissions require operator action. Timeouts or server errors after a possible provider write remain uncertain.

- **Retry failed post** submits an owner-authorized replay for a failed job. Check the Page and correct the underlying fault first. The API accepts POST /jobs/{job_id}/review with the current attempt number in the attempt field. A duplicate or stale decision returns 409. Manual replay preserves prior attempts.
- **Verify existing Facebook post** is available for uncertain live outcomes. Inspect the actual Page including links and media. Supply the Page-qualified post ID in external_post_id alongside attempt. The API checks the Graph response, Page author, timestamp and available text. Owner confirmation is required because metadata cannot prove media identity. Missing evidence keeps the result unknown. Never create a replacement solely because a response was lost.
- Configure the live callback at /api/v1/webhooks/facebook with FACEBOOK_WEBHOOK_TOKEN and FACEBOOK_APP_SECRET. GET verifies the subscription challenge. POST checks the signed raw body. Only Page feed receipt identifiers, action and time are retained. Duplicates and older changes cannot overwrite a newer receipt. Notifications alone cannot establish which job created a post.

## Live publishing

Follow [Facebook setup](FACEBOOK.md) first. Use a separate live Firebase project and configure FIREBASE_STORAGE_BUCKET with the actual private bucket name. Only enable FACEBOOK_PUBLISH_ENABLED=true on an explicitly authorized live deployment. Reconnect the Page to grant pages_manage_posts in addition to pages_show_list and pages_read_engagement. The adapter checks granted permissions and Page content tasks during discovery. Validate access and use an approved test Page for the first live verification.

Text and links use the [Page feed endpoint](https://developers.facebook.com/docs/graph-api/reference/page/feed/). Images use a private multipart transfer to the [Page photos endpoint](https://developers.facebook.com/docs/graph-api/reference/page/photos/). No public object URL is required. Only mock and simulated HTTP responses have been exercised. Meta approval and live publishing remain unverified.
