import { handleUpload, type HandleUploadBody } from '@vercel/blob/client'

/**
 * Hands the browser a short-lived token so it can put a background picture straight
 * into our Vercel Blob store. The picture never passes through this function.
 *
 * There are no accounts in this app, so there is nobody to authenticate: anyone who
 * finds this route can mint a token. What we can do is cap the damage, because the
 * Hobby plan does not bill for overage — it cuts Blob off for 30 days. So the token
 * is good for one small image, at a path we chose, that cannot overwrite anything.
 */

/** Only what a canvas here actually produces. No GIF: we flatten those on the way in. */
const ALLOWED_CONTENT_TYPES = ['image/webp', 'image/jpeg', 'image/png']

/** Matches MAX_SHARE_IMAGE_BYTES in src/features/bingo/background.ts. */
const MAX_UPLOAD_BYTES = 2 * 1024 * 1024

/**
 * The only shape of path a token is ever issued for: `bg/` and 22 base64url
 * characters of client-side randomness (132 bits). Pinned here as well as in the
 * client so a token cannot be talked into writing anywhere else in the store.
 */
const UPLOAD_PATH = /^bg\/[A-Za-z0-9_-]{22}$/

/** A year. The id is random and the bytes behind it never change, so this is safe. */
const CACHE_SECONDS = 60 * 60 * 24 * 365

export default async function handler(request: Request): Promise<Response> {
  if (request.method !== 'POST') {
    return Response.json({ error: 'Method not allowed.' }, { status: 405 })
  }

  let body: HandleUploadBody
  try {
    body = (await request.json()) as HandleUploadBody
  } catch {
    return Response.json({ error: 'Expected a JSON body.' }, { status: 400 })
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

    return Response.json(result)
  } catch (error) {
    return Response.json({ error: (error as Error).message }, { status: 400 })
  }
}
