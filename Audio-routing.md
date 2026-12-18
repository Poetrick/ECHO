# Hear ECHO and send it to voice chat

For listening only, keep **Secondary output** disabled. The headphones button opens Audio settings. Select your headset, leave local monitoring enabled, and press **Test sound** at a low level. You do not need a virtual cable for this.

## Send a mix through an existing virtual cable

1. In **Settings → Audio**, click **Refresh devices**, then **Discord setup**. ECHO checks device names. If Windows hides labels, explicitly starting and stopping a microphone recording may make them available. Without an installed virtual audio driver there is no virtual microphone. ECHO does not install drivers or change system defaults.
2. Choose physical headphones for the local output. Set **Secondary output** to the playback endpoint of your cable, usually **CABLE Input**. The cable carries audio from this playback device to the recording device named **CABLE Output**.
3. In Discord, open **User Settings → Voice & Video** and choose **CABLE Output** as input. Keep Discord output on headphones. For another voice app, select the same recording endpoint if it offers device selection. Never send voice chat playback back into the cable.
4. To include your voice, choose your physical microphone in ECHO and click **Start passthrough**. Leave it off for soundboard-only transmission. Passthrough is off on each launch. **Mute mic** affects the mic, while the speaker button affects soundboard playback. Neither Stop All nor soundboard mute ends mic transmission. Click **End passthrough** to release that mic stream.
5. Check the incoming level in the voice app while playing a short clip. The monitor slider changes headphone loudness. The send slider changes transmitted pad loudness. Master volume changes both. Editor previews are local. The output meter measures the pad mix before the separate output sliders.

## Troubleshooting

Use headphones. Never choose a cable recording endpoint as the passthrough microphone. ECHO blocks common cable names, but cannot identify every driver. If you hear feedback, end passthrough and disable secondary output. If a device disconnects, refresh and reselect it. If a clip is cut off, check the voice app’s input sensitivity and suppression settings. If passthrough is silent, check Windows microphone permissions and make sure a physical mic is selected.
