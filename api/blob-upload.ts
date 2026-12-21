import type { IncomingMessage, ServerResponse } from 'node:http'
import { handleUpload, type HandleUploadBody } from '@vercel/blob/client'

/**
 * Hands the browser a short-lived token so it can put a background picture straight
 * into our Vercel Blob store. The picture never passes through this function.
 *
 * There are no accounts in this app, so there is nobody to authenticate: anyone who
 * finds this route can mint a token. What we can do is cap the damage, because the
 * Hobby plan does not bill for overage — it cuts Blob off for 30 days. So the token
 * is good for one small image, at a path we chose, that cannot overwrite anything.
 *
 * Written against Node's own `IncomingMessage`/`ServerResponse`, which is the calling
 * convention Vercel uses for a plain `api/*.ts` file outside a framework. It used to
 * take a web `Request` and return a `Response`; that shape type-checks and reads
 * nicely, but the runtime passes (req, res) and ignores the return value, so every
 * call hung until the platform timed it out — no status, no body, and a share dialog
 * left waiting on an upload that could never finish.
 */

/** Only what a canvas here actually produces. No GIF: we flatten those on the way in. */
const ALLOWED_CONTENT_TYPES = ['image/webp', 'image/jpeg', 'image/png']

/** Matches MAX_SHARE_IMAGE_BYTES in src/features/background/background.ts. */
const MAX_UPLOAD_BYTES = 2 * 1024 * 1024

/**
 * The only shape of path a token is ever issued for: `bg/` and 22 base64url
 * characters of client-side randomness (132 bits). Pinned here as well as in the
 * client so a token cannot be talked into writing anywhere else in the store.
 */
const UPLOAD_PATH = /^bg\/[A-Za-z0-9_-]{22}$/

/** A year. The id is random and the bytes behind it never change, so this is safe. */
const CACHE_SECONDS = 60 * 60 * 24 * 365

/** Refuse a body big enough to be an attack before spending memory on it. */
const MAX_BODY_BYTES = 64 * 1024

function send(response: ServerResponse, status: number, body: unknown): void {
  response.statusCode = status
  response.setHeader('content-type', 'application/json; charset=utf-8')
  response.end(JSON.stringify(body))
}

/**
 * The parsed body.
 *
 * Vercel's Node runtime usually parses JSON onto `req.body` itself, but that is not
 * promised, and once the stream has been read it cannot be read again. So: use what
 * is already there, and only fall back to draining the stream.
 */
async function readBody(request: IncomingMessage): Promise<unknown> {
  const parsed = (request as IncomingMessage & { body?: unknown }).body
  if (parsed !== undefined && parsed !== null && parsed !== '') {
    return typeof parsed === 'string' ? JSON.parse(parsed) : parsed
  }

  let size = 0
  const chunks: Buffer[] = []
  for await (const chunk of request) {
    const buffer = chunk as Buffer
    size += buffer.length
    if (size > MAX_BODY_BYTES) throw new Error('Body too large.')
    chunks.push(buffer)
  }

  return JSON.parse(Buffer.concat(chunks).toString('utf8'))
}

export default async function handler(
  request: IncomingMessage,
  response: ServerResponse,
): Promise<void> {
  if (request.method !== 'POST') {
    send(response, 405, { error: 'Method not allowed.' })
    return
  }

  let body: HandleUploadBody
  try {
    body = (await readBody(request)) as HandleUploadBody
  } catch {
    send(response, 400, { error: 'Expected a JSON body.' })
    return
  }

  try {
    const result = await handleUpload({
      body,
      request,
      onBeforeGenerateToken: async (pathname) => {
        if (!UPLOAD_PATH.test(pathname)) throw new Error('That is not a path this app writes to.')

        return {
          allowedContentTypes: ALLOWED_CONTENT_TYPES,
          maximumSizeInBytes: MAX_UPLOAD_BYTES,
          // We generate the id ourselves, so the path is already unguessable and
          // the link can carry it without an extension to trip the parser up.
          addRandomSuffix: false,
          // Two ids colliding is a 1-in-2^132 event; a request aiming at someone
          // else's is not. Either way it fails rather than replacing a picture.
          allowOverwrite: false,
          cacheControlMaxAge: CACHE_SECONDS,
        }
      },
    })

    send(response, 200, result)
  } catch (error) {
    send(response, 400, { error: (error as Error).message })
  }
}
