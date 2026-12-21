/* Builds and downloads a 16-bit bitmap image file
Parameters:
- depth (integer): either 16 or 24 denoting color depth
- export_palette (boolean) [optional]: whether or not to export the palette order with the BMP
Globals Used:
- export_bmp_pal_checkbox
- palette_div
- dim
- pixel_grid
- sprite_name
Side-Effects:
- Downloads a file
Return: (undefined) */
function saveBMP(depth, export_palette) {
	if (depth == 15) {
		depth = 16;
	}
	if (depth != 16 && depth != 24) {
		console.error("Color depth should be either 16 or 24 for saving BMP file");
		return;
	}

	if (export_palette === undefined) {
		export_palette = export_bmp_pal_checkbox.checked;
	}

	let palette = [];
	if (export_palette) {
		for (let pal_i = 0; pal_i < palette_div.children.length; pal_i++) {
			if (depth == 16) {
				palette[pal_i] = col15bToCol24b(parseInt(palette_div.children[pal_i].dataset.color15b, 16));
			} else if (depth == 24) {
				palette[pal_i] = parseInt(palette_div.children[pal_i].dataset.color24b, 16);
			}
		}
	}

	const file_size = 54 + dim[0] * dim[1] * (depth == 16 ? 2 : 3) + palette.length * 4;

	let bmp_data = new Uint8Array(file_size);

	/* Write 16-bit (halfword) to BMP data in little-endian at a given index.
	Parameters:
	- i (integer): the index in the array to write to
	- halfword (integer): the 16-bit value to write
	Side-Effects:
	- Updates values in `bmp_data`
	Return: (undefined) */
	function writeH(i, halfword) {
		bmp_data[i] = halfword & 0xFF;
		bmp_data[i + 1] = (halfword & 0xFF00) >> 8;
	}

	/* Write 3 bytes to BMP data in little-endian at a given index.
	Parameters:
	- i (integer): the index in the array to write to
	- data (integer): the 24-bit value to write
	Side-Effects:
	- Updates values in `bmp_data`
	Return: (undefined) */
	function write3B(i, data) {
		bmp_data[i] = data & 0xFF;
		bmp_data[i + 1] = (data & 0xFF00) >> 8;
		bmp_data[i + 2] = (data & 0xFF0000) >> 16;
	}

	/* Write 32-bit (word) to BMP data in little-endian at a given index.
	Parameters:
	- i (integer): the index in the array to write to
	- word (integer): the 32-bit value to write
	Side-Effects:
	- Updates values in `bmp_data`
	Return: (undefined) */
	function writeW(i, word) {
		bmp_data[i] = word & 0xFF;
		bmp_data[i + 1] = (word & 0xFF00) >> 8;
		bmp_data[i + 2] = (word & 0xFF0000) >> 16;
		bmp_data[i + 3] = (word & 0xFF000000) >> 24;
	}

	let img_dim = dim.map((d) => parseInt(d));

	// header
	writeH(0, 0x4D42); // signature
	writeW(2, file_size); // file size

	let color_data_i = 0x36 + palette.length * 4;
	writeW(10, color_data_i); // color data offset

	// info header
	bmp_data[14] = 0x28; // info header size
	writeW(18, img_dim[0]); // image width
	writeW(22, img_dim[1]); // image height
	bmp_data[26] = 1; // number of planes
	bmp_data[28] = depth; // bits per pixel

	writeW(0x2E, palette.length);

	for (let pal_i = 0; pal_i < palette.length; pal_i++) {
		writeW(0x36 + pal_i * 4, palette[pal_i]);
	}

	// color data (normally, you'd have to ensure the bytes of each row is a multiple of 4, but all the sprite widths are multiples of 4, so this is ignored in this code)
	if (depth == 16) {
		for (let y = img_dim[1] - 1; y >= 0; y--) {
			for (let x = 0; x < img_dim[0]; x++) {
				const color_bgr = parseInt(document.getElementById("col_" + pixel_grid[y][x]).dataset.color15b, 16);
				const color_rgb = ((color_bgr & 0b0000000000011111) << 10) | (color_bgr & 0b0000001111100000) | ((color_bgr & 0b0111110000000000) >> 10);

				writeH(color_data_i, color_rgb);

				color_data_i += 2;
			}
		}
	} else if (depth == 24) {
		for (let y = img_dim[1] - 1; y >= 0; y--) {
			for (let x = 0; x < img_dim[0]; x++) {
				const color_rgb = parseInt(document.getElementById("col_" + pixel_grid[y][x]).dataset.color24b, 16);

				write3B(color_data_i, color_rgb);

				color_data_i += 3;
			}
		}
	}

	// download BMP file
	const data_url = URL.createObjectURL(new Blob([bmp_data]));
	const link = document.createElement("a");
	link.href = data_url;
	link.download = sprite_name.value + "-" + depth + "b.bmp";

	link.click();
	URL.revokeObjectURL(data_url);
}

/* Loads a 16-bit bitmap image file into the palette editor and sprite grid
Parameters:
- depth (integer): either 16 or 24 denoting color depth
- file (File) [optional]: the File to load the BMP from
Globals Used:
- dim
- pixel_grid
Side-Effects:
- Updates `pixel_grid` values
- Updates palette color button attributes and styles
- Calls `updatePaletteColorSelection` and `updateSpriteGrid` functions
Return: (undefined) */
async function loadBMP(depth, file) {
	if (depth == 15) {
		depth = 16;
	}
	if (depth != 16 && depth != 24) {
		console.error("Color depth should be either 16 or 24 for saving BMP file");
		return;
	}

	if (file === undefined) {
		if (depth == 16) file = load_bmp_16.files[0];
		if (depth == 24) file = load_bmp_24.files[0];
	}

	e = file;
	let bytes = await file.bytes();

	/* Read byte data from bytes array
	Parameters:
	- i (integer): the index in the array to start read at
	- s (integer): the number of bytes to read
	Return: (integer)
	  The value read */
	function read(i, s) {
		let val = 0;

		for (let offset = 0; offset < s; offset++) {
			val |= bytes[i + offset] << (offset * 8);
		}

		return val;
	}

	if (read(0, 2) != 0x4d42) {
		alert("Failed to read file; please make sure the file is a BMP file.");
		return;
	}

	if (read(0x1C, 2) != depth) {
		alert("BMP image is not " + depth.toString() + "bpp, it is " + read(0x1C, 2).toString() + "bpp.");
		return;
	}

	if (read(0x1E, 4) != 0) {
		alert("This tool does not support compressed BMP images, please use an uncompressed BMP image file.");
		return;
	}

	let byte_depth = depth / 8;

	let bmp_width = read(0x12, 4);
	let bmp_height = read(0x16, 4);
	if (bmp_width != parseInt(dim[0]) || bmp_height != parseInt(dim[1])) {
		if (!confirm("BMP width and height (" + bmp_width.toString() + "x" + bmp_height.toString() + ") does not match sprite editor dimentions (" + dim[0] + "x" + dim[1] + ").\nWill attempt to load into sprite editor.")) {
			return;
		}

		bmp_width = Math.min(bmp_width, parseInt(dim[0]))
		bmp_height = Math.min(bmp_height, parseInt(dim[1]))
	}

	let load_bytes = bmp_width * bmp_height * byte_depth;

	let img_end = read(0x2, 4);
	let img_start = read(0xA, 4);

	if (img_end - img_start < load_bytes) {
		alert("BMP image data appears to be missing data.");
		return;
	}

	let palette_order = new Map();

	let file_palette_size = read(0x2E, 4);

	let track_palette_size;
	if (file_palette_size == 0) {
		track_palette_size = 0;
	} else {
		track_palette_size = file_palette_size;

		for (let pal_i = 0; pal_i < file_palette_size; pal_i++) {
			let col_24 = read(0x36 + pal_i * 4, 4);
			let rgb_15 = col24bToCol15b(col_24).toString(16);
			let rgb_24 = col_24.toString(16);

			let hex_index = "0x" + pal_i.toString(16).toUpperCase();
			let col_button = document.getElementById("col_" + hex_index);

			palette_order.set(rgb_15, hex_index);
			updatePaletteButtonColor(col_button, parseInt(rgb_15, 16));
		}
	}

	let track_pixel = [parseInt(dim[1]) - 1, 0];

	for (let img_offset = 0; img_offset < load_bytes; img_offset += byte_depth) {
		let color;
		let rgb_24;
		let rgb_15;
		if (depth == 16) {
			color = (bytes[img_start + img_offset + 1] << 8) | (bytes[img_start + img_offset]);
			color = ((color & 0b0000000000011111) << 10) | (color & 0b0000001111100000) | ((color & 0b0111110000000000) >> 10);

			rgb_15 = color.toString(16);
			rgb_24 = col15bToCol24b(color).toString(16);
		} else if (depth == 24) {
			color = read(img_start + img_offset, byte_depth);

			rgb_24 = color.toString(16);
			rgb_15 = col24bToCol15b(color).toString(16);

		}

		if (palette_order.get(rgb_15) === undefined) {
			let hex_index = "0x" + track_palette_size.toString(16).toUpperCase();
			let col_button = document.getElementById("col_" + hex_index);

			palette_order.set(rgb_15, hex_index);
			updatePaletteButtonColor(col_button, parseInt(rgb_15, 16));

			track_palette_size++;
		}

		pixel_grid[track_pixel[0]][track_pixel[1]] = palette_order.get(rgb_15);

		track_pixel[1]++;
		if (track_pixel[1] >= bmp_width || track_pixel[1] >= pixel_grid[0].length) {
			track_pixel[1] = 0;
			track_pixel[0]--;
		}
	}

	updatePaletteColorSelection("0x0");
	updateSpriteGrid();
}
