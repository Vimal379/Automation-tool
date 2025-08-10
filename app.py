from flask import Flask, render_template, request, jsonify, send_file
import cv2
import tempfile
import os
from dotenv import load_dotenv
import requests
import speech_recognition as sr
import google.generativeai as genai
import folium
from geopy.geocoders import Nominatim
from twilio.rest import Client
from email.mime.multipart import MIMEMultipart
from email.mime.base import MIMEBase
from email import encoders
import smtplib
from bs4 import BeautifulSoup
from googlesearch import search as google_search
from werkzeug.utils import secure_filename
import time
import base64
import moviepy.editor as mp 

load_dotenv()  # Load from .env file
app = Flask(__name__)
app.secret_key = os.getenv("SECRET_KEY")  # Use secret key from env

# Now load other keys
EMAIL_ADDRESS = os.getenv("EMAIL_ADDRESS")
EMAIL_PASSWORD = os.getenv("EMAIL_PASSWORD")
GEMINI_API_KEY = os.getenv("GEMINI_API_KEY")
TWILIO_SID = os.getenv("TWILIO_SID")
TWILIO_PHONE_NUMBER = os.getenv("TWILIO_PHONE_NUMBER")
TWILIO_AUTH_TOKEN = os.getenv("TWILIO_AUTH_TOKEN")
OPENWEATHER_API_KEY = os.getenv("OPENWEATHER_API_KEY")

genai.configure(api_key=GEMINI_API_KEY)

# Configuration
app.config['UPLOAD_FOLDER'] = 'static/uploads'
app.config['ALLOWED_EXTENSIONS'] = {'png', 'jpg', 'jpeg', 'gif', 'avi', 'mp4'}

# Make sure the folder exists
os.makedirs(app.config['UPLOAD_FOLDER'], exist_ok=True)

# Helper Functions
def allowed_file(filename):
    return '.' in filename and \
           filename.rsplit('.', 1)[1].lower() in app.config['ALLOWED_EXTENSIONS']


def take_photo_with_cv2():
    cam = cv2.VideoCapture(0)
    if not cam.isOpened():
        return None
    time.sleep(0.5)  # warm-up
    ret, frame = cam.read()
    cam.release()
    if ret:
        filename = os.path.join(app.config['UPLOAD_FOLDER'], f'photo_{int(time.time())}.jpg')
        cv2.imwrite(filename, frame)
        return filename
    return None


# def record_video(duration=5):
#     cam = cv2.VideoCapture(0)
#     fourcc = cv2.VideoWriter_fourcc(*'XVID')

#     # Save inside static folder
#     filename = os.path.join('static/videos', f'video_{int(time.time())}.avi')

#     out = cv2.VideoWriter(filename, fourcc, 20.0, (640, 480))
#     start = time.time()
#     while time.time() - start < duration:
#         ret, frame = cam.read()
#         if ret:
#             out.write(frame)
#     cam.release()
#     out.release()
#     return filename

def perform_google_search(query):
    """Modified search function with correct parameters"""
    try:
        # Correct parameter names for the google-search package
        return list(google_search(
            query,
            num=5,       # Number of results
            stop=5,      # Stop after 5 results
            pause=2.0    # Delay between requests
        ))
    except Exception as e:
        raise Exception(f"Search failed: {str(e)}")

def plot_route(source, destination):
    geo = Nominatim(user_agent="route_app")
    loc1 = geo.geocode(source)
    loc2 = geo.geocode(destination)
    route_map = folium.Map(location=[(loc1.latitude + loc2.latitude) / 2, 
                                    (loc1.longitude + loc2.longitude) / 2], zoom_start=6)
    folium.Marker([loc1.latitude, loc1.longitude], tooltip="Source").add_to(route_map)
    folium.Marker([loc2.latitude, loc2.longitude], tooltip="Destination").add_to(route_map)
    folium.PolyLine([[loc1.latitude, loc1.longitude], [loc2.latitude, loc2.longitude]]).add_to(route_map)
    map_file = os.path.join(app.config['UPLOAD_FOLDER'], f'map_{int(time.time())}.html')
    route_map.save(map_file)
    return map_file

def send_email_with_attachment(to_email, filename):
    msg = MIMEMultipart()
    msg['From'] = EMAIL_ADDRESS
    msg['To'] = to_email
    msg['Subject'] = 'Attachment from AI Toolkit'
    with open(filename, 'rb') as f:
        mime = MIMEBase('application', 'octet-stream')
        mime.set_payload(f.read())
        encoders.encode_base64(mime)
        mime.add_header('Content-Disposition', f'attachment; filename="{os.path.basename(filename)}"')
        msg.attach(mime)
    with smtplib.SMTP('smtp.gmail.com', 587) as smtp:
        smtp.starttls()
        smtp.login(EMAIL_ADDRESS, EMAIL_PASSWORD)
        smtp.send_message(msg)

def mic_to_gemini(text):
    try:
        model = genai.GenerativeModel("gemini-1.5-flash")
        response = model.generate_content(text + " in only 3 lines")
        return response.text
    except Exception as e:
        return f"❌ Error: {str(e)}"

def generate_image_with_gemini(prompt):
    model = genai.GenerativeModel("gemini-1.5-flash")
    response = model.generate_content([prompt], generation_config={"response_mime_type": "image/png"})
    image_path = os.path.join(app.config['UPLOAD_FOLDER'], f'gemini_image_{int(time.time())}.png')
    with open(image_path, 'wb') as f:
        f.write(response.parts[0].inline_data.data)
    return image_path

def send_whatsapp(to_number, message):
    client = Client(TWILIO_SID, TWILIO_AUTH_TOKEN)
    client.messages.create(from_='+18453283770', body=message, to=f'{to_number}')

def get_weather(city):
    url = f'https://api.openweathermap.org/data/2.5/weather?q={city}&appid={OPENWEATHER_API_KEY}&units=metric'
    return requests.get(url).json()

# Routes
@app.route('/')
def index():
    return render_template('index.html')

@app.route('/capture_photo', methods=['POST'])
def capture_photo_route():
    try:
        photo_path = take_photo_with_cv2()
        if photo_path:
            return jsonify({'success': True, 'photo_path': photo_path})
        return jsonify({'success': False, 'error': 'Failed to capture photo'})
    except Exception as e:
        return jsonify({'success': False, 'error': str(e)})

@app.route('/upload_video', methods=['POST'])
def upload_video():
    try:
        if 'video' not in request.files:
            return jsonify({'success': False, 'error': 'No video file provided'})

        file = request.files['video']

        # Generate unique filename using timestamp
        extension = file.filename.rsplit('.', 1)[-1].lower() if '.' in file.filename else 'mp4'
        if extension not in app.config['ALLOWED_EXTENSIONS']:
            extension = 'mp4'  # default to mp4 if not allowed

        filename = f"video_{int(time.time())}.{extension}"
        save_path = os.path.join(app.config['UPLOAD_FOLDER'], filename)
        file.save(save_path)

        # OPTIONAL: convert webm to mp4 for compatibility
        if extension == 'webm':
            mp4_path = save_path.replace('.webm', '.mp4')
            clip = mp.VideoFileClip(save_path)
            clip.write_videofile(mp4_path)
            clip.close()
            os.remove(save_path)
            filename = os.path.basename(mp4_path)
            save_path = mp4_path

        return jsonify({'success': True, 'video_path': f"/{app.config['UPLOAD_FOLDER']}/{filename}"})

    except Exception as e:
        return jsonify({'success': False, 'error': str(e)})

@app.route('/google_search', methods=['POST'])
def handle_google_search():  # Renamed function to avoid conflicts
    try:
        query = request.form.get('query')
        if not query:
            return jsonify({'success': False, 'error': 'Empty query'})
            
        results = perform_google_search(query)  # Using renamed function
        return jsonify({'success': True, 'results': results})
    except Exception as e:
        return jsonify({'success': False, 'error': str(e)})

@app.route('/plot_route', methods=['POST'])
def plotroute():
    try:
        source = request.form.get('source')
        destination = request.form.get('destination')
        map_file = plot_route(source, destination)
        return jsonify({'success': True, 'map_file': map_file})
    except Exception as e:
        return jsonify({'success': False, 'error': str(e)})

@app.route('/send_email', methods=['POST'])
def sendemail():
    try:
        if 'file' not in request.files:
            return jsonify({'success': False, 'error': 'No file part'})
        
        file = request.files['file']
        if file.filename == '':
            return jsonify({'success': False, 'error': 'No selected file'})
        
        if file and allowed_file(file.filename):
            filename = secure_filename(file.filename)
            file_path = os.path.join(app.config['UPLOAD_FOLDER'], filename)
            file.save(file_path)
            
            to_email = request.form.get('to_email')
            send_email_with_attachment(to_email, file_path)
            
            # Clean up
            os.remove(file_path)
            
            return jsonify({'success': True})
        return jsonify({'success': False, 'error': 'Invalid file type'})
    except Exception as e:
        return jsonify({'success': False, 'error': str(e)})

@app.route('/ask_gemini', methods=['POST'])
def askgemini():
    try:
        question = request.form.get('question')
        response = mic_to_gemini(question)
        return jsonify({'success': True, 'response': response})
    except Exception as e:
        return jsonify({'success': False, 'error': str(e)})

@app.route('/generate_image', methods=['POST'])
def generateimage():
    try:
        prompt = request.form.get('prompt')
        image_path = generate_image_with_gemini(prompt)
        return jsonify({'success': True, 'image_path': image_path})
    except Exception as e:
        return jsonify({'success': False, 'error': str(e)})

@app.route('/send_whatsapp', methods=['POST'])
def sendwhatsapp():
    try:
        number = request.form.get('number')
        message = request.form.get('message')
        send_whatsapp(number, message)
        return jsonify({'success': True})
    except Exception as e:
        return jsonify({'success': False, 'error': str(e)})

@app.route('/get_weather', methods=['POST'])
def getweather():
    try:
        city = request.form.get('city')
        weather = get_weather(city)
        return jsonify({'success': True, 'weather': weather})
    except Exception as e:
        return jsonify({'success': False, 'error': str(e)})

@app.route('/get_location', methods=['POST'])
def getlocation():
    try:
        loc = requests.get("http://ip-api.com/json/").json()
        ip = requests.get("https://api64.ipify.org?format=json").json()['ip']
        return jsonify({'success': True, 'location': loc, 'ip': ip})
    except Exception as e:
        return jsonify({'success': False, 'error': str(e)})

if __name__ == '__main__':
    if not os.path.exists(app.config['UPLOAD_FOLDER']):
        os.makedirs(app.config['UPLOAD_FOLDER'])
    app.run(debug=True)