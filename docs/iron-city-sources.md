# Iron City source retrieval

The [city index](../assets-src/iron-city-source-index.json) pins 1,013 committed files totaling 515,363,718 bytes at `fedd7a9cd569e0d1146b6cbb7a7b1a62275f8ad8`. This is a separate set from the 2,084 [Underworld files](source-retrieval.md). The two indexes accompany the standalone commercial package. The game can run independently of remote media retrieval.

From a full source checkout with that local commit, verify both sets and independently reproduce the city index.

```sh
node tools/fetch-sources.mjs --verify
node tools/fetch-sources.mjs --verify --index assets-src/iron-city-source-index.json
python3 tools/spec006/city-index.py fedd7a9cd569e0d1146b6cbb7a7b1a62275f8ad8 | cmp - assets-src/iron-city-source-index.json
python3 tools/credit-register.py --committed
```

The source download requires both indexed revisions to be accessible. Once they are accessible, test the downloads with no Git credentials from the extracted archive, using an empty destination outside the game. Check exit status and every hash before recording success.

```sh
dest=$(mktemp -d)
node tools/fetch-sources.mjs --dir "$dest"
node tools/fetch-sources.mjs --dir "$dest" --index assets-src/iron-city-source-index.json
node tools/fetch-sources.mjs --dir "$dest" --verify
node tools/fetch-sources.mjs --dir "$dest" --verify --index assets-src/iron-city-source-index.json
```

Preserve the original media notice, authorship, permission and license evidence. Consult [city rights](evidence/spec002/source-rights.md) and the media credit entry for the specific file. The working game uses exported renditions. Regenerating plates or making a new recording changes the associated source records and requires new review.
