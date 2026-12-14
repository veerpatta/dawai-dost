"""
DAWAI DOST - THE FACE (frontend)

This file draws the three screens. It does not do the thinking:
for that it calls the functions in dawai_brain.py.

To start the app, type this in the terminal:
    streamlit run app.py
"""

import datetime
import os

import streamlit as st

import dawai_brain as brain

st.set_page_config(page_title="Dawai Dost", page_icon="💊", layout="wide")


# ---------------------------------------------------------------
# SMALL HELPERS USED BY THE SCREENS
# ---------------------------------------------------------------
def play(path, autoplay=False):
    """Play a saved voice file. Does nothing if there is no file."""
    if not path or not os.path.exists(path):
        return False
    with open(path, "rb") as file:
        sound = file.read()
    kind = "audio/mpeg" if path.endswith(".mp3") else "audio/wav"
    st.audio(sound, format=kind, autoplay=autoplay)
    return True


def expiry_text(med):
    """A short English line about the expiry date."""
    status, days = brain.expiry_status(med)
    date = f"{med['exp_month']:02d}/{med['exp_year']}"
    if status == "expired":
        return status, f"⛔ EXPIRED ({date})"
    if status == "soon":
        return status, f"⚠️ Expires in {days} days ({date})"
    return status, f"✅ Good till {date}"


def show_medicine(med, who):
    """The big answer Dadaji sees and hears."""
    status, line = expiry_text(med)
    left, right = st.columns([1, 2])
    with left:
        if brain.photo_path(med):
            st.image(brain.photo_path(med), width="stretch")
    with right:
        st.title(med["name"])
        if status == "expired":
            # Never tell someone how to take an expired medicine.
            st.error(line)
            st.header(brain.warning_sentence(who))
            if not play(brain.warning_voice_path(), autoplay=True):
                st.caption("No warning voice yet. Record one in Almaari → Settings.")
        else:
            if status == "soon":
                st.warning(line)
            else:
                st.success(line)
            st.header(brain.build_sentence(med, who))
            if not play(brain.voice_path(med), autoplay=True):
                st.caption("No voice saved for this medicine yet.")
        st.caption("This app helps you remember. It is not a doctor. If you are not sure, ask your family or doctor.")


# ---------------------------------------------------------------
# SCREEN 1: DADAJI
# ---------------------------------------------------------------
def dadaji_screen():
    who = brain.load_settings()["who"]
    st.title(f"🙏 {who}, कौन सी दवा है?")

    medicines = brain.load_medicines()
    if not medicines:
        st.info("The shelf is empty. Open 'Dawai Jodo' to add the first medicine.")
        return

    answer_box = st.container()  # the answer will appear here, at the top

    way = st.radio(
        "How do you want to choose?",
        ["👆 Tap the picture", "📷 Show the sticker", "🤖 Show the pack (AI, needs internet)"],
        horizontal=True,
    )

    if way.startswith("🤖"):
        photo = st.camera_input("Show the name on the pack to the camera")
        if photo:
            shot = brain.prepare_photo(photo.getvalue())
            if st.session_state.get("seen_size") != len(shot):  # ask the AI only once per photo
                st.session_state.seen_size = len(shot)
                with st.spinner("The AI is reading the pack..."):
                    st.session_state.seen = brain.read_medicine_photos([shot])
            guess, message = st.session_state.seen
            match = brain.match_medicine(guess, medicines) if guess else None
            if match:
                st.session_state.chosen = match["id"]
                st.caption(f"The AI read: {guess['name']} {guess['strength']}. " + brain.AI_NOTE)
                if brain.dates_line(guess):
                    st.caption(brain.dates_line(guess))
            elif guess:
                st.session_state.chosen = None
                st.warning(f"The AI read '{guess['name']}', but I am not sure which medicine on the shelf "
                           "that is. Tap its picture, or add it in 'Dawai Jodo'.")
            else:
                st.session_state.chosen = None
                st.warning(message)
    elif way.startswith("📷"):
        photo = st.camera_input("Hold the QR sticker in front of the camera")
        if photo:
            med_id = brain.read_qr(photo.getvalue())
            if med_id and brain.find_medicine(med_id):
                st.session_state.chosen = med_id
            else:
                st.session_state.chosen = None
                st.warning("I cannot see a Dawai Dost sticker. Hold it closer and try again.")
    else:
        columns = st.columns(3)
        for number, med in enumerate(medicines):
            with columns[number % 3]:
                if brain.photo_path(med):
                    st.image(brain.photo_path(med), width="stretch")
                if st.button("🔊 " + med["name"], key="pick_" + med["id"], width="stretch"):
                    st.session_state.chosen = med["id"]

    chosen = brain.find_medicine(st.session_state.get("chosen"))
    if chosen:
        with answer_box:
            with st.container(border=True):
                show_medicine(chosen, who)


# ---------------------------------------------------------------
# SCREEN 2: DAWAI JODO (add a medicine)
# ---------------------------------------------------------------
FORM_KEYS = ["f_name", "f_strength", "f_month", "f_year", "f_use", "f_other_use",
             "f_when", "f_food", "f_dose", "guess", "ai_message", "photos"]


def clear_form():
    for key in FORM_KEYS:
        if key in st.session_state:
            del st.session_state[key]


def forget_ai_answer():
    """New photos mean the old AI answer is no longer about this pack."""
    st.session_state.guess = None
    st.session_state.ai_message = ""
    st.session_state.offline_line = ""


def saved_view(med, who):
    """Shown right after a medicine is saved."""
    st.success(f"Saved! {med['name']} is now on the shelf as {med['id']}.")
    left, right = st.columns(2)
    with left:
        st.subheader("Print this sticker and paste it on the box")
        st.image(brain.qr_path(med), width=300)
        with open(brain.qr_path(med), "rb") as file:
            st.download_button("⬇️ Download sticker", file.read(),
                               file_name=med["id"] + "_sticker.png", mime="image/png")
    with right:
        st.subheader("What Dadaji will hear")
        st.write(brain.build_sentence(med, who))
        if not play(brain.voice_path(med)):
            st.warning("No voice was saved. You can add one later from Almaari.")
    if st.button("➕ Add another medicine", type="primary"):
        del st.session_state["saved_id"]
        st.rerun()


def add_screen():
    who = brain.load_settings()["who"]
    st.title("➕ Dawai Jodo")
    st.caption("For the grandchild. Do this at home, with the real pack and the doctor's prescription.")

    just_saved = brain.find_medicine(st.session_state.get("saved_id"))
    if just_saved:
        saved_view(just_saved, who)
        return

    # ---- Step 1: photos ----
    st.header("Step 1 · Take 2 or 3 photos of the pack")
    st.caption("Front side for the name, back side for the expiry date. The first photo becomes the picture on the shelf.")
    photos = st.session_state.setdefault("photos", [])

    source = st.radio("Photos from", ["Camera", "Saved photos"], horizontal=True)
    if source == "Camera":
        shot = st.camera_input("Take a photo, then press 'Keep this photo'")
        if shot and len(photos) < 3:
            if st.button(f"➕ Keep this photo ({len(photos) + 1} of 3)"):
                new_photo = brain.prepare_photo(shot.getvalue())
                if new_photo not in photos:  # do not keep the same photo twice
                    photos.append(new_photo)
                forget_ai_answer()
                st.rerun()
    else:
        files = st.file_uploader("Choose up to 3 photos", type=["jpg", "jpeg", "png"],
                                 accept_multiple_files=True)
        if files and st.button("➕ Use these photos"):
            st.session_state.photos = [brain.prepare_photo(f.getvalue()) for f in files[:3]]
            forget_ai_answer()
            st.rerun()

    if photos:
        for column, kept in zip(st.columns(3), photos):
            column.image(kept, width="stretch")
        if st.button("🗑️ Start again with new photos"):
            st.session_state.photos = []
            forget_ai_answer()
            st.rerun()

    # ---- Step 2: AI reads it ----
    st.header("Step 2 · Let the AI read it")
    if st.button("🤖 Read with AI", disabled=not photos):
        with st.spinner("The AI is reading the photos..."):
            guess, message = brain.read_medicine_photos(photos)
        st.session_state.guess = guess
        st.session_state.ai_message = message
        if guess:  # put the AI's answer into the boxes below
            st.session_state.f_name = guess["name"]
            st.session_state.f_strength = guess["strength"]
            if guess["expiry_month"]:
                st.session_state.f_month = guess["expiry_month"]
            if guess["expiry_year"] in year_choices():
                st.session_state.f_year = guess["expiry_year"]
            if guess["use"]:  # the AI only suggests the use; the person confirms it in Step 4
                st.session_state.f_use = guess["use"]

    # NEW: the date can also be read WITHOUT internet (offline eye + our own date rules)
    if st.button("📅 Read the date without internet", disabled=not photos):
        with st.spinner("The offline eye is reading the dates..."):
            answer = brain.read_dates_offline(photos)
        st.session_state.offline_line = brain.offline_dates_line(answer)
        if answer and answer["sure"] and answer["expiry"]:   # only a date we are SURE about is filled in
            st.session_state.f_month = answer["expiry"]["month"]
            if answer["expiry"]["year"] in year_choices():
                st.session_state.f_year = answer["expiry"]["year"]
    if st.session_state.get("offline_line"):
        st.info(st.session_state.offline_line)

    guess = st.session_state.get("guess")
    if st.session_state.get("ai_message"):
        if guess:
            st.info(st.session_state.ai_message)
            st.caption(brain.AI_NOTE)
            if guess["salt"]:
                st.caption("Printed composition: " + guess["salt"])
            if guess["use"]:
                st.caption(f"The AI thinks it is for: {guess['use']}. Confirm this with the prescription in Step 4.")
            if guess["expiry_month"] and guess["expiry_year"]:
                st.caption(brain.dates_line(guess))
            else:
                st.warning("The AI could NOT read the expiry date for sure. Look at the pack and fill it in. "
                           + guess.get("date_note", ""))
        else:
            st.warning(st.session_state.ai_message)

    # ---- Step 3: human checks ----
    st.header("Step 3 · Check with the real pack")
    left, right = st.columns(2)
    name = left.text_input("Medicine name", key="f_name")
    strength = right.text_input("Strength (like 500 mg)", key="f_strength")
    if "f_year" not in st.session_state:  # start on this year
        st.session_state.f_year = datetime.date.today().year
    month = left.selectbox("Expiry month", list(range(1, 13)), key="f_month")
    year = right.selectbox("Expiry year", year_choices(), key="f_year")

    # ---- Step 4: from the prescription ----
    st.header("Step 4 · Copy from the doctor's prescription")
    st.caption("The AI may suggest what the medicine is for. YOU confirm it with the doctor's paper. "
               "The dose is never decided by the AI.")
    left, right = st.columns(2)
    use = left.selectbox("What is it for?", list(brain.USES) + ["Other"], key="f_use")
    if use == "Other":
        use = left.text_input("Type it in Hindi (like: घुटनों का दर्द)", key="f_other_use")
    dose = right.selectbox("How much?", list(brain.DOSES), key="f_dose")
    when = left.multiselect("When?", list(brain.TIMES), default=["Morning"], key="f_when")
    food = right.radio("With food?", list(brain.FOOD), horizontal=True, key="f_food")

    # ---- Step 5: voice ----
    st.header("Step 5 · Record your voice")
    draft = {"name": name or "...", "use": use or "...", "when": when, "food": food,
             "dose": dose, "exp_month": month, "exp_year": year}
    sentence = brain.build_sentence(draft, who)
    st.write("Press the microphone and read this aloud:")
    st.subheader(sentence)
    clip = st.audio_input("Your voice for " + who)

    use_cloud = False
    if brain.cloud_voice_ready():
        use_cloud = st.checkbox("I did not record. Make the voice with the voice service (needs internet).")

    # ---- Step 6: save ----
    st.header("Step 6 · Save")
    ready = bool(name.strip()) and bool(use.strip()) and bool(photos)
    if not ready:
        st.caption("You need a photo, a name and a use before you can save.")
    if st.button("💾 Save this medicine", type="primary", disabled=not ready):
        med = brain.add_medicine(name, strength, use, when, food, dose, month, year, photos[0])
        if clip:
            brain.save_recorded_voice(med, clip.getvalue())
        elif use_cloud:
            if not brain.make_cloud_voice(med, brain.build_sentence(med, who)):
                st.session_state.voice_problem = True
        if guess:
            brain.log_ai_check(guess, med)
        brain.make_qr(med)
        clear_form()
        st.session_state.saved_id = med["id"]
        st.rerun()


def year_choices():
    this_year = datetime.date.today().year
    return list(range(this_year - 3, this_year + 9))


# ---------------------------------------------------------------
# SCREEN 3: ALMAARI (the shelf)
# ---------------------------------------------------------------
def shelf_screen():
    settings = brain.load_settings()
    who = settings["who"]
    st.title("🗄️ Almaari")

    medicines = brain.load_medicines()
    # the medicine that expires first is shown first
    medicines.sort(key=lambda med: brain.expiry_status(med)[1])

    if not medicines:
        st.info("The shelf is empty. Open 'Dawai Jodo' to add the first medicine.")

    for med in medicines:
        status, line = expiry_text(med)
        with st.container(border=True):
            picture, facts, tools = st.columns([1, 2, 1])
            with picture:
                if brain.photo_path(med):
                    st.image(brain.photo_path(med), width="stretch")
            with facts:
                st.subheader(f"{med['id']} · {med['name']} {med['strength']}")
                if status == "expired":
                    st.error(line)
                elif status == "soon":
                    st.warning(line)
                else:
                    st.success(line)
                st.write(brain.build_sentence(med, who))
                if not play(brain.voice_path(med)):
                    st.caption("No voice yet.")
                    new_clip = st.audio_input("Record the voice now", key="rec_" + med["id"])
                    if new_clip:
                        brain.save_recorded_voice(med, new_clip.getvalue())
                        st.rerun()
            with tools:
                if os.path.exists(brain.qr_path(med)):
                    st.image(brain.qr_path(med), width=150)
                if st.button("🗑️ Remove", key="del_" + med["id"]):
                    brain.delete_medicine(med["id"])
                    st.rerun()

    # ---- AI report card ----
    st.header("🤖 AI report card")
    report = brain.ai_report()
    if report["photos"] == 0:
        st.caption("Nothing yet. Every time the AI reads a photo and you correct it, the score is kept here.")
    else:
        st.write(f"The AI has read **{report['photos']}** photos. This is how often it was right:")
        one, two, three = st.columns(3)
        one.metric("Name", f"{report['name']} of {report['photos']}")
        two.metric("Strength", f"{report['strength']} of {report['photos']}")
        three.metric("Expiry date", f"{report['expiry']} of {report['photos']}")
        if report["mistakes"]:
            st.write("Where the AI was wrong and a human fixed it:")
            st.table(report["mistakes"])

    # ---- Settings ----
    st.header("⚙️ Settings")
    new_who = st.selectbox("Who is this app for?", brain.WHO_CHOICES,
                           index=brain.WHO_CHOICES.index(who) if who in brain.WHO_CHOICES else 0)
    if new_who != who:
        settings["who"] = new_who
        brain.save_settings(settings)
        st.rerun()

    st.subheader("The 'expired' warning voice")
    st.write("Record this once. It plays for ANY medicine that has expired:")
    st.info(brain.warning_sentence(who))
    if not play(brain.warning_voice_path()):
        st.caption("No warning voice recorded yet.")
    warning_clip = st.audio_input("Record the warning", key="warning_rec")
    if warning_clip and st.button("💾 Save warning voice"):
        brain.save_warning_voice(warning_clip.getvalue())
        st.rerun()
    if brain.cloud_voice_ready() and st.button("Make the warning with the voice service"):
        if not brain.make_cloud_warning(who):
            st.error("The voice service did not answer. Record it yourself instead.")
        else:
            st.rerun()


# ---------------------------------------------------------------
# THE MENU: which screen to show
# ---------------------------------------------------------------
st.sidebar.title("💊 Dawai Dost")
screen = st.sidebar.radio("Open", ["🙏 Dadaji", "➕ Dawai Jodo", "🗄️ Almaari"])
st.sidebar.caption("AI reading: " + ("ready ✅" if brain.ai_ready() else "no key, type by hand"))
st.sidebar.caption(brain.AI_NOTE)
st.sidebar.markdown("Made with ❤️ by your grandson **Pujit Kothari**")

if st.session_state.pop("voice_problem", False):
    st.warning("The voice service did not answer. Record the voice from Almaari instead.")

if screen.startswith("🙏"):
    dadaji_screen()
elif screen.startswith("➕"):
    add_screen()
else:
    shelf_screen()

st.markdown("<p style='text-align:center;color:gray;margin-top:2em'>Made with ❤️ by your grandson "
            "<b>Pujit Kothari</b></p>", unsafe_allow_html=True)
