<?php
/**
 * Settings fields configuration for Wirefront Settings Framework
 * Define your settings fields here as an array. This file is loaded by the main plugin.
 *
 */

// Include data sources for dynamic field options
require_once plugin_dir_path(__FILE__) . 'wf-settings-data-sources.php';

return [
    // Page configuration (special fields for page settings)
    "page_title" => "WaterSnap Settings",
    "page_description" => "Configure your watermark settings below. These settings will be saved and applied to your images.",
    
    [
        "id" => "enable-watermark",
        "label" => "Enable Watermark",
        "type" => "checkbox",
        "value" => false,
        "required" => false,
        "description" => "Check this option to enable or disable the watermark."
    ],
    [
        "id" => "watermark",
        "label" => "Watermark Image",
        "type" => "file",
        "value" => null,
        "required" => true,
        "accept" => ["image/*"],
        "description" => "Upload a watermark image to be applied to your content."
    ],
    [
        "id" => "position",
        "label" => "Watermark Position",
        "type" => "select",
        "options" => [
            [ "value" => "bottom-left", "label" => "Bottom Left" ],
            [ "value" => "bottom-right", "label" => "Bottom Right" ],
            [ "value" => "top-left", "label" => "Top Left" ],
            [ "value" => "top-right", "label" => "Top Right" ],
            [ "value" => "center", "label" => "Center" ],
            [ "value" => "center-bottom", "label" => "Center Bottom" ],
            [ "value" => "center-top", "label" => "Center Top" ]
        ],
        "value" => "bottom-right",
        "required" => true,
        "description" => "Select the position where the watermark should be applied."
    ],
    [
        "id" => "size",
        "label" => "Watermark Size(%)",
        "type" => "slider",
        "value" => 20,
        "min" => 1,
        "max" => 100,
        "step" => 1,
        "required" => false,
        "description" => "Set the size of the watermark."
    ],
    [
        "id" => "opacity",
        "label" => "Watermark Opacity(%)",
        "type" => "slider",
        "value" => 80,
        "min" => 1,
        "max" => 100,
        "step" => 1,
        "required" => false,
        "description" => "Set the opacity of the watermark."
    ],
    [
        "id" => "offset-x",
        "label" => "X-Offset(px)",
        "type" => "slider",
        "value" => 10,
        "min" => -1000,
        "max" => 1000,
        "step" => 1,
        "required" => false,
        "description" => "Set the horizontal offset of the watermark in pixels."
    ],
    [
        "id" => "offset-y",
        "label" => "Y-Offset(px)",
        "type" => "slider",
        "value" => 10,
        "min" => -1000,
        "max" => 1000,
        "step" => 1,
        "required" => false,
        "description" => "Set the vertical offset of the watermark in pixels."
    ]
];
