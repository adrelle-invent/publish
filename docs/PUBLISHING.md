# Immediate publishing

## Try it locally

Run `make setup` and `make up-full`. Sign in at [AD. Publish](http://127.0.0.1:5173), open **Accounts**, connect the demo Facebook provider and choose Studio Journal and Field Notes. No external post is made in mock mode.

1. Select **Compose**, choose Pages and write a message. A draft may be saved without a Page.
2. Optionally add a link or one still image. The preview shows the first selected Page and approximates the post. Facebook determines the final rendering.
3. Select **Save draft**. Use **Posts → Drafts** to edit or delete it.
4. Select **Publish now** and review the target names in the confirmation. Each Page gets an independent result. Use **Posts → Publication history** to review previous attempts.
5. If a response is lost, refresh the results and inspect the destination Page before starting another post. Creating a new draft creates a separate publishing operation.

The UI filters the posts loaded so far. Use **Load more** to fetch older records. Needs attention includes failed, partially published and unconfirmed posts.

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
| POST /posts/{id}/publish | Submit the saved revision, for example `{"revision":1}` |
| GET /posts/{id}/publications | Per-target outcomes |
| GET /publications, GET /publications/{id} | Publication history and detail |

List endpoints return items and next_cursor. Pass the cursor back as cursor with a limit of 1–50. Each publication stores a content snapshot, target identity, status, timestamps and provider identifier when available.

## Failure semantics

A single atomic Firestore batch checks the saved draft update time, reserves its revision and creates all per-Page records. If a competing edit wins, the publish request returns 409 without contacting the provider. Concurrent or repeated submissions of that same revision read existing outcomes. Only the winning request calls the provider. A stale revision is rejected. After submission the post becomes immutable. Duplicate suppression does not extend to newly created drafts.

Execution is sequential within the HTTP request. A confirmed rejection is failed. A timeout, server failure, or missing success identifier is unknown. Unknown takes precedence over partial success in the aggregate status. A mixed success and confirmed rejection is partially_published. Each target retains its own result. No automatic provider retries run.

If the API stops or persistence fails after reservation, records may remain pending or publishing. There is no background pickup, automatic reconciliation or manual replay yet. A provider may have performed the operation even if the database lacks confirmation. Inspect the Page before any manual action. Atlas delivery and recovery are future milestones.

## Live publishing

Follow [Facebook setup](FACEBOOK.md) first. Use a separate live Firebase project and configure FIREBASE_STORAGE_BUCKET with the actual private bucket name. Only enable FACEBOOK_PUBLISH_ENABLED=true on an explicitly authorized live deployment. Reconnect the Page to grant pages_manage_posts in addition to pages_show_list and pages_read_engagement. The adapter checks granted permissions and Page content tasks during discovery. Validate access and use an approved test Page for the first live verification.

Text and links use the [Page feed endpoint](https://developers.facebook.com/docs/graph-api/reference/page/feed/). Images use a private multipart transfer to the [Page photos endpoint](https://developers.facebook.com/docs/graph-api/reference/page/photos/). No public object URL is required. Only mock and simulated HTTP responses have been exercised. Meta approval and live publishing remain unverified.
