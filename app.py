from flask import Flask, render_template, jsonify, request
import pandas as pd
import math

app = Flask(__name__)

# Load and preprocess embeddings
df = pd.read_csv('bert_embeddings.csv')

# Normalize coordinates to a reasonable range for visualization
min_x, max_x = df['X'].min(), df['X'].max()
min_y, max_y = df['Y'].min(), df['Y'].max()

df['norm_x'] = ((df['X'] - min_x) / (max_x - min_x)) * 10000
df['norm_y'] = ((df['Y'] - min_y) / (max_y - min_y)) * 10000

# Create a spatial index for fast querying
# Group words by grid cells for efficient retrieval
GRID_SIZE = 200
grid = {}

for idx, row in df.iterrows():
    grid_x = int(row['norm_x'] // GRID_SIZE)
    grid_y = int(row['norm_y'] // GRID_SIZE)
    key = (grid_x, grid_y)
    
    if key not in grid:
        grid[key] = []
    
    grid[key].append({
        'word': row['Words'],
        'x': float(row['norm_x']),
        'y': float(row['norm_y'])
    })

@app.route('/')
def index():
    return render_template('index.html')

@app.route('/api/words')
def get_words():
    """
    Get words in a viewport
    Query params: x, y, zoom (where zoom is a scale factor)
    """
    try:
        # Parse query parameters
        viewport_x = float(request.args.get('x', 5000))
        viewport_y = float(request.args.get('y', 5000))
        zoom = float(request.args.get('zoom', 1.0))
        width = float(request.args.get('width', 800))
        height = float(request.args.get('height', 600))
        
        # Calculate viewport bounds in world coordinates
        # The visible area depends on zoom level
        visible_width = width / zoom
        visible_height = height / zoom
        
        min_x = viewport_x - visible_width / 2
        max_x = viewport_x + visible_width / 2
        min_y = viewport_y - visible_height / 2
        max_y = viewport_y + visible_height / 2
        
        # Find grid cells that intersect with viewport
        grid_min_x = int(min_x // GRID_SIZE) - 1
        grid_max_x = int(max_x // GRID_SIZE) + 1
        grid_min_y = int(min_y // GRID_SIZE) - 1
        grid_max_y = int(max_y // GRID_SIZE) + 1
        
        words = []
        for grid_x in range(grid_min_x, grid_max_x + 1):
            for grid_y in range(grid_min_y, grid_max_y + 1):
                key = (grid_x, grid_y)
                if key in grid:
                    for word_data in grid[key]:
                        if min_x <= word_data['x'] <= max_x and min_y <= word_data['y'] <= max_y:
                            words.append(word_data)
        
        # Limit results to avoid overwhelming the client
        max_results = 5000
        if len(words) > max_results:
            # Keep the most central words
            words.sort(key=lambda w: (w['x'] - viewport_x)**2 + (w['y'] - viewport_y)**2)
            words = words[:max_results]
        
        return jsonify({
            'words': words,
            'bounds': {
                'min_x': min_x,
                'max_x': max_x,
                'min_y': min_y,
                'max_y': max_y
            },
            'world_size': {
                'width': 10000,
                'height': 10000
            }
        })
    except Exception as e:
        return jsonify({'error': str(e)}), 400

@app.route('/api/stats')
def get_stats():
    """Get overall statistics about the dataset"""
    return jsonify({
        'total_words': len(df),
        'bounds': {
            'min_x': float(df['norm_x'].min()),
            'max_x': float(df['norm_x'].max()),
            'min_y': float(df['norm_y'].min()),
            'max_y': float(df['norm_y'].max())
        }
    })

if __name__ == '__main__':
    app.run(debug=True, port=5000)
