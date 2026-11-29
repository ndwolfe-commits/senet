# Senet on the App Store: status and checklist

Working branch: `ios`. The live web game (`main`, GitHub Pages) is not touched by anything here.

## Ready

- iPhone app shell (Capacitor 8) around the same game code. Portrait only, iPhone only.
- Everything ships inside the app: film, lettering, computer opponent. Playing the computer and two-on-one-phone work with no connection.
- Camera and microphone permission texts are in place. The app shell grants the web page camera access after iOS asks the player.
- Encryption declaration set (standard HTTPS/WSS only), so no export paperwork per upload.
- Invites sent from the app point to the web version, so the other player needs nothing installed.
- `iPhone app build check` workflow: compiles on every push to `ios` (unsigned).
- `Send to TestFlight` workflow: builds, signs and uploads. Started by hand. Fails with a plain message if the Apple key is missing.

## Needs Nathan

1. **App name.** Plain "Senet" is very likely taken (Senet Deluxe, Senet (AG), Egyptian Senet and others exist). Proposed: **Senet: Face to Face**. Alternatives: Senet Live, Senet with Friends, Senet of the Pharaohs.
2. **App ID** `net.nathanwolfe.senet`. Permanent after first upload.
3. **Create the app record** (after the first run has registered the app ID, as with Word Burn) in App Store Connect (Apps > + > New App): platform iOS, the name, primary language English (UK), bundle ID as above, SKU `senet`. Apple's API cannot do this step.
4. **Add the three secrets** to the senet repository, same names and values as Word Burn: ASC_KEY_ID, ASC_ISSUER_ID, ASC_KEY_P8. The team ID is looked up from Apple.
5. **Approve the privacy page** (`docs/privacy.html`, draft, not published) and a contact email for it.
6. **Cloudflare account** for the video relay (outstanding).

## Recommended before public release (not needed for TestFlight)

- Move the game link off the free public test servers (EMQX, HiveMQ) to our own small relay on the same Cloudflare account. Reasons: those servers are meant for testing and can go down; anyone who guesses a room code could read that game; the last game state stays stored on them, which makes the privacy answers messier.
- Screenshots (6.9-inch iPhone): home, board mid-game, computer level picker, a face-to-face game.

## Listing draft

- Subtitle: The world's oldest board game, with friends
- Category: Games / Board. Age rating: 4+ (no user-generated content beyond typed messages between invited players; check the questionnaire).
- Description:
  Senet was played in Egypt five thousand years ago and buried with Tutankhamun. Play it now: against the computer at three levels, with a friend on the same phone, or face to face with someone far away, seeing and hearing each other while you play. Send a link; they join from any phone, no download needed. Includes a three-minute film on how the game was found and how to play.
- Keywords: senet,egypt,ancient,board game,backgammon,pharaoh,tutankhamun,family,video,friends

## Notes for Apple's reviewer (draft)

No account or sign-in. To try it alone: Play the computer > Easy. Online play: tap Play online, send the link to a second device (any phone browser works); faces and voice can be switched off on the first screen. Typed messages go only between the two invited players; there is no public chat or matchmaking with strangers.
