const spotifyApi = {
    clientId: 'e742e4cb62d14b78b4eb742fbc9eb096',
    // Must exactly match a Redirect URI saved in your Spotify app settings.
    // Use 127.0.0.1 (not localhost) when testing locally.
    redirectUri: window.location.origin + window.location.pathname,
    scopes: ['user-read-private', 'user-read-email'],
    playlistId: '4gA62nLU1GMXLkLrUVgu7o',
    trackId: '0TAmnCzOtqRfvA38DDLTjj',
    accessToken: null,

    randomString: function(length) {
        const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
        return Array.from(crypto.getRandomValues(new Uint8Array(length)), x => chars[x % chars.length]).join('');
    },

    sha256Base64Url: async function(text) {
        const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
        return btoa(String.fromCharCode(...new Uint8Array(hash)))
            .replace(/=/g, '').replace(/\+/g, '-').replace(/\//g, '_');
    },

    // Step 1: send the user to Spotify to log in
    authenticate: async function() {
        const verifier = this.randomString(64);
        sessionStorage.setItem('spotify_verifier', verifier);
        const params = new URLSearchParams({
            client_id: this.clientId,
            response_type: 'code',
            redirect_uri: this.redirectUri,
            scope: this.scopes.join(' '),
            code_challenge_method: 'S256',
            code_challenge: await this.sha256Base64Url(verifier)
        });
        window.location.href = `https://accounts.spotify.com/authorize?${params}`;
    },

    // Step 2: swap the returned ?code= for an access token
    handleRedirect: async function() {
        const code = new URLSearchParams(window.location.search).get('code');
        if (!code) return false;
        const res = await fetch('https://accounts.spotify.com/api/token', {
            method: 'POST',
            headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
            body: new URLSearchParams({
                client_id: this.clientId,
                grant_type: 'authorization_code',
                code: code,
                redirect_uri: this.redirectUri,
                code_verifier: sessionStorage.getItem('spotify_verifier')
            })
        });
        const data = await res.json();
        if (!data.access_token) throw new Error(data.error_description || 'Spotify login failed');
        this.accessToken = data.access_token;
        history.replaceState({}, '', this.redirectUri);
        return true;
    },

    api: async function(path) {
        const res = await fetch(`https://api.spotify.com/v1${path}`, {
            headers: { 'Authorization': `Bearer ${this.accessToken}` }
        });
        if (!res.ok) throw new Error(`Spotify returned ${res.status} for ${path}`);
        return res.json();
    },

    // Since Feb 2026 the endpoint is /items (was /tracks) and each entry's song is "item" (was "track")
    fetchPlaylist: async function(playlistId) {
        const data = await this.api(`/playlists/${playlistId || this.playlistId}/items?limit=50`);
        this.displaySongs(data.items || []);
    },

    fetchTrack: async function(trackId) {
        return this.api(`/tracks/${trackId || this.trackId}`);
    },

    displaySongs: function(songs) {
        const songList = document.getElementById('song-list');
        if (!songList) return; // this page has no list, nothing to show
        songList.innerHTML = '';

        songs.forEach(entry => {
            const song = entry.item || entry.track;
            if (!song) return;
            const listItem = document.createElement('li');
            listItem.textContent = `${song.name} by ${song.artists.map(artist => artist.name).join(', ')}`;
            songList.appendChild(listItem);
        });
    }
};

// Only runs the API flow if a #song-list element exists on the page.
// The Spotify players in index.html are embeds and work without logging in.
document.addEventListener('DOMContentLoaded', async () => {
    if (!document.getElementById('song-list')) return;
    try {
        if (await spotifyApi.handleRedirect()) {
            await spotifyApi.fetchPlaylist();
        }
    } catch (error) {
        console.error('Spotify error:', error);
    }
});

// Loads the Spotify playlist player into the Music screen
spotifyApi.embedUrl = 'https://open.spotify.com/embed/playlist/4gA62nLU1GMXLkLrUVgu7o?utm_source=generator';

spotifyApi.openMusic = function() {
    const container = document.querySelector('#music .spotify-embed');
    if (!container) return;

    let iframe = container.querySelector('iframe');
    if (!iframe) {
        iframe = document.createElement('iframe');
        iframe.style.borderRadius = '12px';
        iframe.width = '100%';
        iframe.height = '352';
        iframe.setAttribute('frameborder', '0');
        iframe.setAttribute('allow', 'autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture');
        container.appendChild(iframe);
    }
    if (iframe.getAttribute('src') !== this.embedUrl) {
        iframe.setAttribute('src', this.embedUrl);
    }
};

// When the Music button on the home screen is clicked, load the playlist.
// Screen switching itself is still handled by your main.js.
document.addEventListener('DOMContentLoaded', () => {
    const musicButton = document.querySelector('.menu-item[data-target="music"]');
    if (musicButton) {
        musicButton.addEventListener('click', () => spotifyApi.openMusic());
    }
});

// To start login (for example from a button): spotifyApi.authenticate();