# Sim racing hardware

Open **Sim rig** (steering-wheel symbol in the top-right toolbar), from the showroom test rig or a driving challenge.

1. Connect the wheel, pedal set and optional sequential paddles, with the vendor drivers running if necessary. Keep the site in the foreground and move or press a control so the browser discovers it.
2. Center the wheel and release the pedals. Choose **Detect** for each input and move just that physical control. A numeric device/channel list also allows manual assignment; devices need not be from a single manufacturer or USB connection.
3. Record the wheel's center, full left and full right. For each pedal, record the released and fully pressed values. This automatically handles reversed axes, asymmetric travel and opposing combined pedal axes. Adjust deadzones to remove input noise.
4. Optionally bind downshift, upshift and deployment. Save and enable. The connected devices must be centered and released before driving; the same neutral check is required after a disconnect, browser focus loss or remap. The physical wheel directly commands steering rack travel with the simulation's existing dynamics, without the keyboard/stick speed-assist curve.
5. Release the gas while braking. In Test rig and the cooperative local driver, full braking held after stopping deliberately selects reverse (the same simulated reverse behavior as the keyboard). Use the keyboard or standard-pad button to disable the rig profile without forgetting calibration.

Control recognition depends on the operating system, vendor driver and browser. PitLens uses the [W3C Gamepad API](https://www.w3.org/TR/gamepad/) to read normalized channels from hardware the browser actually exposes. A missing controller may require a compatible vendor driver or a different browser; PitLens cannot guarantee any specific wheel brand. Force feedback, raw vendor HID protocols, H-pattern gear selection, clutch simulation and real hardware validation are not implemented. Browser tests use simulated separate USB wheel and pedal devices. Calibration is stored locally, never uploaded.
