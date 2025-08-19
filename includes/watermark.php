<?php
/**
 * WaterSnap Watermark Functionality
 * 
 * This file contains all the watermark processing functions for the WaterSnap plugin.
 * Handles automatic watermarking of uploaded images with support for multiple formats
 * and proper transparency preservation.
 * 
 * @package WaterSnap
 * @since 1.0.0
 */

if (!defined('ABSPATH')) exit;

/**
 * Apply watermark to uploaded images
 *
 * @param array $metadata Image metadata
 * @param int $attachment_id Attachment ID
 * @return array Modified metadata
 */
function watersnap_apply_watermark($metadata, $attachment_id) {
    // Check if watermarking is enabled
    if (!wf_settings_val('enable-watermark')) {
        return $metadata;
    }
    
    // Get watermark settings
    $watermark_id = wf_settings_val('watermark');
    if (!$watermark_id) {
        error_log('WaterSnap: No watermark image configured');
        return $metadata;
    }
    
    // Validate watermark file exists
    $watermark_file = get_attached_file($watermark_id);
    if (!$watermark_file || !file_exists($watermark_file)) {
        error_log('WaterSnap: Watermark file not found (ID: ' . $watermark_id . ')');
        return $metadata;
    }
    
    // Get the original image file path
    $original_file = get_attached_file($attachment_id);
    if (!$original_file || !file_exists($original_file)) {
        return $metadata;
    }
    
    // Check if this is an image
    $image_type = wp_check_filetype($original_file);
    if (strpos($image_type['type'], 'image/') !== 0) {
        return $metadata;
    }
    
    // Avoid watermarking the watermark itself
    if ($attachment_id === $watermark_id) {
        return $metadata;
    }
    
    // Check if GD library is available
    if (!extension_loaded('gd')) {
        error_log('WaterSnap: GD library not available');
        return $metadata;
    }
    
    // Apply watermark to the original image
    $watermarked = watersnap_process_image($original_file, $watermark_id);
    if (!$watermarked) {
        error_log('WaterSnap: Failed to apply watermark to original image: ' . $original_file);
    }
    
    // Apply watermark to all generated sizes
    if (isset($metadata['sizes']) && is_array($metadata['sizes'])) {
        $base_dir = dirname($original_file);
        
        foreach ($metadata['sizes'] as $size_name => $size_data) {
            $size_file = $base_dir . '/' . $size_data['file'];
            if (file_exists($size_file)) {
                $size_watermarked = watersnap_process_image($size_file, $watermark_id);
                if (!$size_watermarked) {
                    error_log('WaterSnap: Failed to apply watermark to size "' . $size_name . '": ' . $size_file);
                }
            }
        }
    }
    
    return $metadata;
}

/**
 * Process a single image file and apply watermark
 *
 * @param string $image_path Path to the image file
 * @param int $watermark_id Watermark attachment ID
 * @return bool Success status
 */
function watersnap_process_image($image_path, $watermark_id) {
    // Get watermark file path
    $watermark_path = get_attached_file($watermark_id);
    if (!$watermark_path || !file_exists($watermark_path)) {
        return false;
    }
    
    // Get image info
    $image_info = getimagesize($image_path);
    $watermark_info = getimagesize($watermark_path);
    
    if (!$image_info || !$watermark_info) {
        return false;
    }
    
    // Skip very small images that would make watermarks illegible
    if ($image_info[0] < 100 || $image_info[1] < 100) {
        return true; // Consider it "successful" but skip processing
    }
    
    // Create image resources
    $image = watersnap_create_image_resource($image_path, $image_info[2]);
    $watermark = watersnap_create_image_resource($watermark_path, $watermark_info[2]);
    
    if (!$image || !$watermark) {
        if ($image) imagedestroy($image);
        if ($watermark) imagedestroy($watermark);
        return false;
    }
    
    // Get settings with defaults
    $position = wf_settings_val('position') ?: 'bottom-right';
    $size = max(1, min(100, wf_settings_val('size') ?: 20)); // Clamp between 1-100%
    $opacity = max(1, min(100, wf_settings_val('opacity') ?: 80)); // Clamp between 1-100%
    $offset = max(0, wf_settings_val('offset') ?: 10); // Minimum 0px offset
    
    // Calculate watermark dimensions
    $image_width = imagesx($image);
    $image_height = imagesy($image);
    $watermark_width = imagesx($watermark);
    $watermark_height = imagesy($watermark);
    
    // Calculate new watermark size based on percentage
    $new_watermark_width = (int)($image_width * ($size / 100));
    $new_watermark_height = (int)($watermark_height * ($new_watermark_width / $watermark_width));
    
    // Ensure watermark isn't bigger than the image
    if ($new_watermark_width > $image_width - 20 || $new_watermark_height > $image_height - 20) {
        $scale_factor = min(
            ($image_width - 20) / $new_watermark_width,
            ($image_height - 20) / $new_watermark_height
        );
        $new_watermark_width = (int)($new_watermark_width * $scale_factor);
        $new_watermark_height = (int)($new_watermark_height * $scale_factor);
    }
    
    // Ensure minimum watermark size
    if ($new_watermark_width < 10 || $new_watermark_height < 10) {
        imagedestroy($image);
        imagedestroy($watermark);
        return true; // Skip very small watermarks
    }
    
    // Create resized watermark with proper transparency handling
    $resized_watermark = imagecreatetruecolor($new_watermark_width, $new_watermark_height);
    
    // Enhanced transparency preservation for PNG watermarks
    imagealphablending($resized_watermark, false);
    imagesavealpha($resized_watermark, true);
    $transparent = imagecolorallocatealpha($resized_watermark, 0, 0, 0, 127);
    imagefill($resized_watermark, 0, 0, $transparent);
    imagealphablending($resized_watermark, true);
    
    // Resize watermark while preserving transparency
    imagecopyresampled(
        $resized_watermark, $watermark,
        0, 0, 0, 0,
        $new_watermark_width, $new_watermark_height,
        $watermark_width, $watermark_height
    );
    
    // Calculate position coordinates
    $position_coords = watersnap_calculate_position(
        $image_width, $image_height,
        $new_watermark_width, $new_watermark_height,
        $position, $offset
    );
    
    // Enhanced transparency handling for final image
    if ($image_info[2] === IMAGETYPE_PNG) {
        // For PNG images, preserve transparency properly
        imagealphablending($image, true);
        imagesavealpha($image, true);
        
        // Use imagecopy instead of imagecopymerge for PNG to preserve transparency
        if ($opacity >= 100) {
            imagecopy(
                $image, $resized_watermark,
                $position_coords['x'], $position_coords['y'],
                0, 0,
                $new_watermark_width, $new_watermark_height
            );
        } else {
            // For opacity < 100%, we need to create a temporary image with adjusted alpha
            $temp_watermark = watersnap_apply_opacity($resized_watermark, $opacity);
            imagecopy(
                $image, $temp_watermark,
                $position_coords['x'], $position_coords['y'],
                0, 0,
                $new_watermark_width, $new_watermark_height
            );
            imagedestroy($temp_watermark);
        }
    } else {
        // For JPEG, GIF, and other formats, use the standard merge method
        imagealphablending($image, true);
        imagecopymerge(
            $image, $resized_watermark,
            $position_coords['x'], $position_coords['y'],
            0, 0,
            $new_watermark_width, $new_watermark_height,
            $opacity
        );
    }
    
    // Save the watermarked image
    $result = watersnap_save_image($image, $image_path, $image_info[2]);
    
    // Clean up memory
    imagedestroy($image);
    imagedestroy($watermark);
    imagedestroy($resized_watermark);
    
    return $result;
}

/**
 * Apply opacity to a watermark image for PNG transparency
 *
 * @param resource $watermark The watermark image resource
 * @param int $opacity Opacity percentage (1-100)
 * @return resource New image resource with applied opacity
 */
function watersnap_apply_opacity($watermark, $opacity) {
    $width = imagesx($watermark);
    $height = imagesy($watermark);
    
    // Create a new image with transparency
    $temp = imagecreatetruecolor($width, $height);
    imagealphablending($temp, false);
    imagesavealpha($temp, true);
    $transparent = imagecolorallocatealpha($temp, 0, 0, 0, 127);
    imagefill($temp, 0, 0, $transparent);
    
    // Copy the watermark pixel by pixel, adjusting alpha channel
    for ($x = 0; $x < $width; $x++) {
        for ($y = 0; $y < $height; $y++) {
            $color = imagecolorat($watermark, $x, $y);
            $alpha = ($color >> 24) & 0xFF;
            $red = ($color >> 16) & 0xFF;
            $green = ($color >> 8) & 0xFF;
            $blue = $color & 0xFF;
            
            // Adjust alpha based on opacity
            $new_alpha = $alpha + (127 - $alpha) * (100 - $opacity) / 100;
            $new_alpha = min(127, max(0, $new_alpha));
            
            $new_color = imagecolorallocatealpha($temp, $red, $green, $blue, $new_alpha);
            imagesetpixel($temp, $x, $y, $new_color);
        }
    }
    
    return $temp;
}

/**
 * Create image resource from file
 *
 * @param string $path Image file path
 * @param int $type Image type constant
 * @return resource|false Image resource or false on failure
 */
function watersnap_create_image_resource($path, $type) {
    $image = false;
    
    switch ($type) {
        case IMAGETYPE_JPEG:
            $image = imagecreatefromjpeg($path);
            break;
        case IMAGETYPE_PNG:
            $image = imagecreatefrompng($path);
            // Preserve transparency for PNG
            if ($image) {
                imagealphablending($image, false);
                imagesavealpha($image, true);
            }
            break;
        case IMAGETYPE_GIF:
            $image = imagecreatefromgif($path);
            break;
        case IMAGETYPE_WEBP:
            if (function_exists('imagecreatefromwebp')) {
                $image = imagecreatefromwebp($path);
            }
            break;
    }
    
    return $image;
}

/**
 * Save image resource to file
 *
 * @param resource $image Image resource
 * @param string $path File path to save
 * @param int $type Image type constant
 * @return bool Success status
 */
function watersnap_save_image($image, $path, $type) {
    switch ($type) {
        case IMAGETYPE_JPEG:
            return imagejpeg($image, $path, 90);
        case IMAGETYPE_PNG:
            // Ensure transparency is preserved
            imagesavealpha($image, true);
            return imagepng($image, $path);
        case IMAGETYPE_GIF:
            return imagegif($image, $path);
        case IMAGETYPE_WEBP:
            if (function_exists('imagewebp')) {
                return imagewebp($image, $path, 90);
            }
            break;
    }
    return false;
}

/**
 * Calculate watermark position coordinates
 *
 * @param int $image_width Image width
 * @param int $image_height Image height
 * @param int $watermark_width Watermark width
 * @param int $watermark_height Watermark height
 * @param string $position Position setting
 * @param int $offset Offset in pixels
 * @return array Coordinates array with x and y
 */
function watersnap_calculate_position($image_width, $image_height, $watermark_width, $watermark_height, $position, $offset) {
    $x = 0;
    $y = 0;
    
    switch ($position) {
        case 'top-left':
            $x = $offset;
            $y = $offset;
            break;
        case 'top-right':
            $x = $image_width - $watermark_width - $offset;
            $y = $offset;
            break;
        case 'bottom-left':
            $x = $offset;
            $y = $image_height - $watermark_height - $offset;
            break;
        case 'bottom-right':
            $x = $image_width - $watermark_width - $offset;
            $y = $image_height - $watermark_height - $offset;
            break;
        case 'center':
            $x = ($image_width - $watermark_width) / 2;
            $y = ($image_height - $watermark_height) / 2;
            break;
        case 'center-top':
            $x = ($image_width - $watermark_width) / 2;
            $y = $offset;
            break;
        case 'center-bottom':
            $x = ($image_width - $watermark_width) / 2;
            $y = $image_height - $watermark_height - $offset;
            break;
    }
    
    // Ensure coordinates are within image bounds
    $x = max(0, min($x, $image_width - $watermark_width));
    $y = max(0, min($y, $image_height - $watermark_height));
    
    return ['x' => (int)$x, 'y' => (int)$y];
}

/**
 * Initialize watermark functionality
 * This function is called when the watermark module is loaded
 */
function watersnap_init_watermark() {
    // Hook into WordPress image processing
    add_filter('wp_generate_attachment_metadata', 'watersnap_apply_watermark', 10, 2);
}

// Initialize the watermark functionality
watersnap_init_watermark();