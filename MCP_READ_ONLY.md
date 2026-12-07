# Optional read-only MCP

The private HTTP endpoint is `/mcp`. It supports JSON-RPC `initialize` (protocol 2025-03-26), `notifications/initialized`, `tools/list`, and `tools/call`. There are no Sleeper write tools. An admin can POST to `/api/admin/mcp-token` from an authenticated, same-origin session to generate/rotate one random read-only bearer token. The server stores only its hash. Keep the token in a compatible client's secret store; **never put it in the member ChatGPT prompt**. Public-sharing revocation does not rotate this separate credential; rotate it to revoke MCP clients.

Allowlist: `get_league_context`, `get_standings`, `get_team_roster`, `get_matchup`, `get_player_week_stats` (returned fantasy points only), `get_trade_valuation`, `simulate_trade`, `simulate_remaining_season`, `get_draft_history`. All output carries snapshot freshness. Simulations use the same deterministic analytics package as the dashboard. Source URLs are fixed; no generic proxy or arbitrary URL fetch exists.

This is a manual-token integration for clients supporting that authorization mode. It does not include OAuth discovery/consent. **Do not claim arbitrary ChatGPT accounts can connect to it.** A supported ChatGPT connector workflow may require OAuth, admin approval and different plan permissions; these are not provisioned or tested. Plugin directory submission is optional future work and is not instant publication.

Tests check unauthenticated denial and the initialized tool surface with a generated test token. A real clean-member account connection requires explicit account authorization and a deployed HTTPS host.
