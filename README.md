# 🧊 miscellaneous multiplayer game 🧊

- repo: techmaster2013/mmg
- tab: 🧊 mmg 🧊
- game: 🧊 miscellaneous multiplayer game 🧊
- version: v0.whatever-the-fuck
- Cubey is permanent
- singleplayer + the disrespectful tooltip 💀
- names
- simple Cubey customization
- gamemodes
- Firebase rooms
- web + eventual downloadable version
- intentionally not Roblox 2.0

---

Firebase setup
1. Firebase Console → Authentication → Sign-in method → enable Anonymous.
2. Realtime Database → Rules → paste database.rules.json → Publish.
3. Deploy these files together: index.html, style.css, game.js, chat.js, rounds.js.

Gameplay
- Every listed mode has a start button: free roam, tag, survival, tag x survival, pvp, hot potato, meteor shower, infection, king of the hill, origin escape, and tiny cubey.
- Survival, tag-survival, and meteor shower use falling hazards. Tag and tag-survival transfer the tag on contact. Infection spreads on contact. Hot potato passes on contact and eliminates the holder when its timer expires. PVP uses charged contact attacks and health. King of the hill awards points while holding the center. Origin escape starts away from the origin and ends when a player reaches it. Tiny cubey uses a smaller player size.
- Dash works in every mode and has a 15-second cooldown. Shift is the default key.
- Settings lets each player change movement keybinds. The cosmetic selector includes none, outline, crown, and checker.
- The player's name label uses their selected cube color. Multiplayer remote movement is interpolated for smoother motion.
- Chat works in multiplayer and locally in singleplayer. Commands: /help, /coords, /coordinates, and /w name message. The chat can be collapsed.

Room behavior
- Firebase Anonymous Authentication gives each browser a Firebase UID. No password form is required.
- The room creator's UID is stored as ownerUid. Only that owner can change room settings, start/manage rounds, approve joins, reroll the code, and manage the public listing.
- Players can update their own player record. Specific member-only writes are allowed for gameplay state (tag transfer, mode state, and PVP health). Chat messages are tied to the authenticated sender UID.
- Join approval is OFF by default. When enabled, new joiners submit a request and wait for the owner to approve or deny it.
- Public room listing is OFF by default. Rooms remain joinable by code; they appear in the public directory only when the owner enables public listing.
- Owner room settings include cube size, movement speed, coordinate visibility, chat, and dash permission.
- The owner can reroll the four-character room code. Connected players are moved to the new code.
- When the owner leaves or disconnects, the room status changes to ended. Connected players are returned to the menu, and the room is removed from public discovery.

Important limitations
- Anonymous accounts are browser/device identities. They do not provide account recovery or cross-device sign-in. Enable email/password or a federated provider later if you want permanent user accounts.
- Players must be allowed to update their own coordinates for multiplayer movement. Firebase rules cannot make client-sent coordinates or client-side scoring cheat-proof; authoritative game logic would require a trusted backend.
- Existing rooms created before this version do not have ownerUid. Create fresh rooms after deploying this update.
- The JavaScript files were syntax-checked, the HTML IDs were checked against selectors, and the rules JSON was parsed locally. A live multi-browser Firebase test was not available in this environment, so deploy the rules and test with two browsers before relying on room approvals or host-disconnect behavior.


LATEST GAMEPLAY/UI UPDATE
- Dash is now a one-shot directional burst on the dash key, not a sustained speed multiplier. It moves the player a short distance instantly and has a 15-second cooldown.
- Meteor Shower has been removed from the mode selector because it duplicated Survival.
- Added sunglasses, halo, antenna, bowtie, stripes, and sparkle cosmetics.
- Join approval and public listing are configured from the in-game room owner panel only. Both are off by default when a room is created.
- Room owner panel also contains cube size, movement speed, coordinate visibility, chat, and dash settings.
