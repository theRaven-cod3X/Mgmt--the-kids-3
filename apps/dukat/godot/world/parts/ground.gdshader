shader_type canvas_item;
render_mode unshaded;
// One piece of the map. The upper half of the picture says what the ground is, the lower half how high it lies.

uniform vec3 ground[8] : source_color;
uniform float waves = 1.0;
uniform float dot_size = 1.0; // squares of the world in one dot of the piece

float kind(sampler2D map, ivec2 at) {
	return round(texelFetch(map, clamp(at, ivec2(0), ivec2(255)), 0).r * 255.0);
}

void fragment() {
	ivec2 at = ivec2(floor(vec2(UV.x * 256.0, UV.y * 512.0)));
	float tile = kind(TEXTURE, at);
	float high = floor(texelFetch(TEXTURE, at + ivec2(0, 256), 0).r * 255.0 + 0.5);
	vec3 colour = ground[int(tile)];
	if (tile < 2.0) {
		colour *= 0.78 + high / 420.0;
		if (dot_size < 1.5) {
			// Small crests wander over the water, and foam lies where it meets the land.
			float crest = sin(float(at.x) * 0.9 + float(at.y) * 0.35 + TIME * 0.9) * sin(float(at.y) * 1.3 - TIME * 0.6);
			colour += waves * 0.05 * step(0.72, crest);
			float shore = max(max(kind(TEXTURE, at + ivec2(1, 0)), kind(TEXTURE, at - ivec2(1, 0))), max(kind(TEXTURE, at + ivec2(0, 1)), kind(TEXTURE, at - ivec2(0, 1))));
			if (shore > 1.5) {
				colour = mix(colour, vec3(1.0), 0.22 + waves * 0.12 * sin(TIME * 1.4 + float(at.x + at.y) * 0.6));
			}
		}
	} else {
		colour *= 0.9 + mod(floor(high / 4.0), 5.0) * 0.035;
	}
	COLOR = vec4(colour, 1.0);
}
