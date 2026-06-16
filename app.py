from flask import Flask, jsonify, render_template, request
import requests
from bs4 import BeautifulSoup
import feedparser
import time
from datetime import datetime

app = Flask(__name__)

# Cache configuration
FEED_URL = "https://docs.cloud.google.com/feeds/bigquery-release-notes.xml"
CACHE_DURATION = 600  # 10 minutes in seconds
_feed_cache = None
_cache_updated_at = 0

def fetch_and_parse_feed(bypass_cache=False):
    global _feed_cache, _cache_updated_at
    
    current_time = time.time()
    if not bypass_cache and _feed_cache and (current_time - _cache_updated_at < CACHE_DURATION):
        return _feed_cache, False # Served from cache, no network fetch

    try:
        response = requests.get(FEED_URL, timeout=10)
        response.raise_for_status()
        
        feed = feedparser.parse(response.content)
        parsed_items = []
        
        for entry in feed.entries:
            date_str = entry.title # e.g. "June 15, 2026"
            entry_link = entry.link
            
            # Extract updated timestamp if available
            updated_iso = entry.updated if 'updated' in entry else None
            
            content_html = entry.content[0].value if 'content' in entry else (entry.summary if 'summary' in entry else "")
            
            if not content_html:
                continue
                
            soup = BeautifulSoup(content_html, 'html.parser')
            
            # Resolve relative links
            for a in soup.find_all('a', href=True):
                href = a['href']
                if href.startswith('/'):
                    if href.startswith('//'):
                        a['href'] = 'https:' + href
                    else:
                        a['href'] = 'https://cloud.google.com' + href
                elif not href.startswith('http://') and not href.startswith('https://') and not href.startswith('#'):
                    a['href'] = 'https://cloud.google.com/bigquery/docs/' + href
            
            current_type = "Notice"
            current_elements = []
            
            # Unique ID generation helper for each sub-update
            update_idx = 0
            
            def save_item(type_str, elements):
                nonlocal update_idx
                html_snippet = "".join(str(el) for el in elements).strip()
                if html_snippet:
                    # Parse text for search and tweets
                    temp_soup = BeautifulSoup(html_snippet, 'html.parser')
                    text_snippet = temp_soup.get_text().strip()
                    
                    # Generate a unique anchor ID for this specific update
                    anchor_id = f"{date_str.replace(' ', '_').replace(',', '')}_{type_str.lower()}_{update_idx}"
                    update_idx += 1
                    
                    # Clean up the entry link to avoid duplicate anchors
                    base_link = entry_link.split('#')[0]
                    link_with_anchor = f"{base_link}#{date_str.replace(' ', '_').replace(',', '')}"
                    
                    parsed_items.append({
                        'id': anchor_id,
                        'date': date_str,
                        'date_iso': updated_iso,
                        'type': type_str,
                        'html': html_snippet,
                        'text': text_snippet,
                        'link': link_with_anchor
                    })

            # Traverse top-level tags in the entry content
            for child in soup.children:
                if child.name in ['h3', 'h4', 'h2']:
                    if current_elements:
                        save_item(current_type, current_elements)
                    current_type = child.get_text().strip()
                    current_elements = []
                else:
                    if child.name is not None or str(child).strip():
                        current_elements.append(child)
                        
            # Save the final element group
            if current_elements:
                save_item(current_type, current_elements)
                
        # Sort items: newer dates first
        # Usually feedparser entries are in reverse chronological order, but we ensure sorting consistency.
        def parse_date(item):
            try:
                # e.g., "June 15, 2026"
                return datetime.strptime(item['date'], "%B %d, %Y")
            except ValueError:
                # Fallback to date_iso if datetime parsing fails
                if item.get('date_iso'):
                    try:
                        return datetime.fromisoformat(item['date_iso'].replace('Z', '+00:00'))
                    except ValueError:
                        pass
                return datetime.min
                
        parsed_items.sort(key=parse_date, reverse=True)
        
        _feed_cache = parsed_items
        _cache_updated_at = current_time
        return _feed_cache, True # Fetched and updated cache
        
    except Exception as e:
        print(f"Error fetching or parsing feed: {e}")
        # If fetch fails but cache exists, fall back to cache
        if _feed_cache:
            return _feed_cache, False
        raise e

@app.route('/')
def index():
    return render_template('index.html')

@app.route('/api/updates')
def get_updates():
    bypass_cache = request.args.get('bypass_cache', 'false').lower() == 'true'
    try:
        updates, was_fetched = fetch_and_parse_feed(bypass_cache=bypass_cache)
        return jsonify({
            'success': True,
            'fetched_now': was_fetched,
            'last_updated': datetime.fromtimestamp(_cache_updated_at).strftime('%Y-%m-%d %H:%M:%S'),
            'count': len(updates),
            'updates': updates
        })
    except Exception as e:
        return jsonify({
            'success': False,
            'error': str(e)
        }), 500

if __name__ == '__main__':
    app.run(host='0.0.0.0', port=5001, debug=True)
