# Connecting External Clients to Twiggy Genie MCP Server

## Endpoint

- **Local:** `http://localhost:4000/mcp`
- **Production (after Render deploy):** `https://<your-render-service>.onrender.com/mcp`
- **Transport:** Streamable HTTP (`@modelcontextprotocol/sdk`)
- **Authentication:** `Authorization: Bearer <TOKEN>`

## 1. Generate a Fresh Evaluation Bearer Token

```bash
curl -X POST http://localhost:4000/api/eval/token \
  -H "Content-Type: application/json" \
  -d '{
    "diet": "veg",
    "allergens": ["peanuts"],
    "city": "Mumbai",
    "budget": 500
  }'
```

Response:

```json
{ "token": "<YOUR_JWT_TOKEN>" }
```

## 2. Connect with MCP Inspector

```bash
npx @modelcontextprotocol/inspector
```

In the MCP Inspector UI:
1. Transport Type: **Streamable HTTP**
2. URL: `http://localhost:4000/mcp`
3. Add HTTP Header: `Authorization: Bearer <YOUR_JWT_TOKEN>`
4. Click **Connect** → **List Tools**
5. Verify the exact 8 tools appear:
   - `search_restaurants`
   - `get_menu`
   - `add_to_cart`
   - `view_cart`
   - `preview_order`
   - `place_order`
   - `track_order`
   - `cancel_order`

## 3. Claude Desktop / Cursor Example (`mcp.json`)

```json
{
  "mcpServers": {
    "twiggy-genie": {
      "url": "https://<your-render-service>.onrender.com/mcp",
      "headers": {
        "Authorization": "Bearer <YOUR_JWT_TOKEN>"
      }
    }
  }
}
```
