import urllib.request
import xml.etree.ElementTree as ET
import re
from flask import Flask, render_template, jsonify

app = Flask(__name__)

FEED_URL = "https://docs.cloud.google.com/feeds/bigquery-release-notes.xml"

def fetch_and_parse_feed():
    try:
        response = urllib.request.urlopen(FEED_URL, timeout=10)
        xml_data = response.read()
        root = ET.fromstring(xml_data)
        
        entries = []
        ns = {'atom': 'http://www.w3.org/2005/Atom'}
        
        # Get overall feed updated timestamp
        feed_updated_elem = root.find('atom:updated', ns)
        feed_updated = feed_updated_elem.text if feed_updated_elem is not None else ""
        
        unique_id_counter = 0
        for entry in root.findall('atom:entry', ns):
            title = entry.find('atom:title', ns).text
            updated = entry.find('atom:updated', ns).text
            link_elem = entry.find('atom:link', ns)
            link = link_elem.attrib.get('href', '') if link_elem is not None else ''
            
            content_elem = entry.find('atom:content', ns)
            content_html = content_elem.text if content_elem is not None else ''
            
            # Parse individual updates from content HTML
            # Look for <h3>[Type]</h3> followed by the HTML content
            pattern = re.compile(r'<h3>(.*?)</h3>(.*?)(?=<h3>|$)', re.DOTALL)
            matches = pattern.findall(content_html)
            
            updates = []
            for update_type, update_body in matches:
                # Clean up type and body
                utype = update_type.strip()
                ubody = update_body.strip()
                
                # Strip leading/trailing tag wraps in body if needed, but keep formatting
                updates.append({
                    'id': f"update_{unique_id_counter}",
                    'type': utype,
                    'body': ubody
                })
                unique_id_counter += 1
                
            entries.append({
                'date': title.strip() if title else "",
                'updated': updated.strip() if updated else "",
                'link': link.strip(),
                'updates': updates
            })
            
        return {
            'status': 'success',
            'feed_updated': feed_updated,
            'data': entries
        }
        
    except Exception as e:
        return {
            'status': 'error',
            'message': str(e)
        }

@app.route('/')
def index():
    return render_template('index.html')

@app.route('/api/release-notes')
def get_release_notes():
    data = fetch_and_parse_feed()
    return jsonify(data)

if __name__ == '__main__':
    app.run(host='127.0.0.1', port=5000, debug=True)
