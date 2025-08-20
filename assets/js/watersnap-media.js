/**
 * WaterSnap Media Library Integration
 * Handles watermarking of existing images in the WordPress Media Library
 */

(function($) {
    'use strict';
    
    let isProcessing = false;
    
    // Debug function
    function debug(message, data) {
        if (typeof watersnap_ajax !== 'undefined' && watersnap_ajax.debug) {
            console.log('[WaterSnap]', message, data || '');
        }
    }
    
    // Simple fallback injection for debugging
    function forceAddWatermarkButtons() {
        debug('Force adding watermark buttons as fallback');
        
        // Force add bulk action
        if ($('#bulk-action-selector-top option[value="watermark"]').length === 0) {
            $('#bulk-action-selector-top, #bulk-action-selector-bottom').append('<option value="watermark">Apply Watermark</option>');
            debug('Force added bulk watermark action');
        }
        
        // Force add bulk watermark button for grid view
        const $mediaToolbar = $('.media-toolbar-secondary .media-selection, .media-toolbar .media-selection');
        if ($mediaToolbar.length > 0 && $mediaToolbar.find('.bulk-watermark-btn').length === 0) {
            const $bulkBtn = $('<button type="button" class="button bulk-watermark-btn">Bulk Watermark</button>');
            $mediaToolbar.prepend($bulkBtn);
            debug('Force added bulk watermark button to grid view');
        }
        
        // Force add grid buttons
        $('.attachment').each(function(index) {
            if ($(this).find('.watermark-btn').length === 0) {
                const attachmentId = $(this).data('id') || $(this).attr('data-id') || 'unknown-' + index;
                const $btn = $('<button class="button watermark-btn" data-id="' + attachmentId + '" style="position:absolute;bottom:5px;left:5px;z-index:999;font-size:11px;padding:2px 6px;">Add Watermark</button>');
                $(this).css('position', 'relative').append($btn);
            }
        });
        
        // Force add list buttons
        $('.wp-list-table tbody tr').each(function(index) {
            if ($(this).find('.watermark-btn').length === 0) {
                const $checkbox = $(this).find('input[type="checkbox"]').first();
                const attachmentId = $checkbox.val() || 'unknown-' + index;
                const $actions = $(this).find('.row-actions');
                if ($actions.length > 0) {
                    $actions.append(' | <span class="watermark"><button type="button" class="button-link watermark-btn" data-id="' + attachmentId + '">Add Watermark</button></span>');
                }
            }
        });
        
        debug('Force injection complete. Buttons found:', $('.watermark-btn').length, 'Bulk buttons:', $('.bulk-watermark-btn').length);
    }
    
    // Initialize when DOM is ready
    $(document).ready(function() {
        debug('Initializing WaterSnap media library functionality');
        
        // Check if we're on the right page
        if (typeof pagenow !== 'undefined' && pagenow !== 'upload') {
            debug('Not on upload page, skipping initialization');
            return;
        }
        
        // Check if watersnap_ajax is loaded
        if (typeof watersnap_ajax === 'undefined') {
            console.error('[WaterSnap] watersnap_ajax object not found. Make sure the WaterSnap plugin is activated.');
            return;
        }
        
        // Always initialize UI even if not configured, so users can see what's available
        initializeMediaLibraryWatermark();
        
        // Show configuration message if not enabled
        if (!watersnap_ajax.enabled) {
            debug('Watermarking not enabled or configured');
            console.log('[WaterSnap] Watermarking is not enabled or configured. Buttons will be shown but will prompt for configuration. Configure at:', watersnap_ajax.settings_url);
        }
        
        // Add a manual trigger for debugging
        if (watersnap_ajax.debug) {
            console.log('[WaterSnap] Debug mode enabled. Run watersnap_force_buttons() in console to force add buttons.');
            window.watersnap_force_buttons = forceAddWatermarkButtons;
        }
    });
    
    /**
     * Initialize the media library watermark functionality
     */
    function initializeMediaLibraryWatermark() {
        debug('Starting media library watermark initialization');
        
        // Wait a bit for WordPress to fully load the media library
        setTimeout(function() {
            // Add bulk action
            addBulkWatermarkAction();
            
            // Add individual watermark buttons
            addIndividualWatermarkButtons();
            
            // Add bulk watermark button for grid view
            addBulkWatermarkButton();
            
            // Handle bulk action form submission
            handleBulkActionSubmission();
            
            // Handle individual watermark buttons
            handleIndividualWatermarkButtons();
            
            // Handle bulk watermark button
            handleBulkWatermarkButton();
            
        // Debug information display for troubleshooting
        setTimeout(function() {
            if (watersnap_ajax.debug) {
                const debugInfo = {
                    'Page': typeof pagenow !== 'undefined' ? pagenow : 'unknown',
                    'jQuery version': $.fn.jquery,
                    'Attachments found': $('.attachment').length,
                    'List rows found': $('.wp-list-table tbody tr').length,
                    'Bulk selectors found': $('#bulk-action-selector-top').length,
                    'Watermark buttons added': $('.watermark-btn').length
                };
                debug('Debug information:', debugInfo);
                
                // If no buttons were added, show troubleshooting info
                if ($('.watermark-btn').length === 0 && ($('.attachment').length > 0 || $('.wp-list-table tbody tr').length > 0)) {
                    console.warn('[WaterSnap] No watermark buttons were added. This might be due to DOM structure changes in WordPress. Debug info:', debugInfo);
                    console.log('[WaterSnap] Try running watersnap_force_buttons() in console to force add buttons for testing.');
                }
            }
        }, 2000);
        }, 500);
        
        // Re-initialize when view changes (list/grid view)
        $(document).on('click', '.view-switch a', function() {
            debug('View switch detected, re-initializing buttons');
            setTimeout(function() {
                addIndividualWatermarkButtons();
                addBulkWatermarkButton();
            }, 500);
        });
        
        // Re-initialize when pagination changes
        $(document).on('click', '.tablenav-pages a', function() {
            debug('Pagination change detected, re-initializing buttons');
            setTimeout(function() {
                addIndividualWatermarkButtons();
                addBulkWatermarkButton();
            }, 500);
        });
        
        // Re-initialize on AJAX complete (for any dynamic content loading)
        $(document).ajaxComplete(function(event, xhr, settings) {
            if (settings.url && settings.url.indexOf('admin-ajax.php') !== -1) {
                debug('AJAX complete detected, re-initializing buttons');
                setTimeout(function() {
                    addIndividualWatermarkButtons();
                    addBulkWatermarkButton();
                }, 200);
            }
        });
    }
    
    /**
     * Add bulk watermark button for grid view (appears when items are selected)
     */
    function addBulkWatermarkButton() {
        debug('Setting up bulk watermark button for grid view');
        
        // Check if we're in grid view and if buttons area exists
        const $mediaToolbar = $('.media-toolbar-secondary, .media-toolbar');
        if ($mediaToolbar.length === 0) {
            debug('Media toolbar not found, skipping bulk button setup');
            return;
        }
        
        // Monitor selection changes to show/hide bulk watermark button
        $(document).on('change', '.attachments .attachment input[type="checkbox"], input[name="media[]"]', function() {
            updateBulkWatermarkButton();
        });
        
        // Also monitor for programmatic selection changes
        $(document).on('click', '.attachment', function() {
            setTimeout(updateBulkWatermarkButton, 100);
        });
        
        // Initial check
        setTimeout(updateBulkWatermarkButton, 500);
    }
    
    /**
     * Update bulk watermark button visibility based on selection
     */
    function updateBulkWatermarkButton() {
        const selectedCount = getSelectedAttachmentsCount();
        debug('Selected attachments count:', selectedCount);
        
        // Find the toolbar where buttons appear
        let $toolbar = $('.media-toolbar-secondary .media-selection');
        if ($toolbar.length === 0) {
            $toolbar = $('.media-toolbar .media-selection');
        }
        if ($toolbar.length === 0) {
            // Fallback: look for delete button container
            $toolbar = $('.delete-selected-button').parent();
        }
        
        if ($toolbar.length === 0) {
            debug('Toolbar not found for bulk watermark button');
            return;
        }
        
        // Remove existing bulk watermark button
        $toolbar.find('.bulk-watermark-btn').remove();
        
        // Add bulk watermark button if items are selected
        if (selectedCount > 0) {
            const $bulkBtn = $('<button type="button" class="button media-button button-large bulk-watermark-btn">Apply Watermark</button>');
            
            // Insert before the delete button if it exists, otherwise append
            const $deleteBtn = $toolbar.find('.delete-selected-button');
            if ($deleteBtn.length > 0) {
                $deleteBtn.before($bulkBtn);
            } else {
                $toolbar.append($bulkBtn);
            }
            
            debug('Bulk watermark button added to toolbar');
        }
    }
    
    /**
     * Get count of selected attachments in grid view
     */
    function getSelectedAttachmentsCount() {
        // Try multiple ways to get selected count
        let count = 0;
        
        // Method 1: Check selected attachments in grid view
        count = $('.attachment.selected').length;
        if (count > 0) return count;
        
        // Method 2: Check checkboxes
        count = $('.attachments input[type="checkbox"]:checked').length;
        if (count > 0) return count;
        
        // Method 3: Check media selection
        count = $('input[name="media[]"]:checked').length;
        if (count > 0) return count;
        
        // Method 4: Check for WordPress selection state
        if (typeof wp !== 'undefined' && wp.media && wp.media.frame) {
            const selection = wp.media.frame.state().get('selection');
            if (selection && selection.length) {
                count = selection.length;
            }
        }
        
        return count;
    }
    
    /**
     * Handle bulk watermark button clicks
     */
    function handleBulkWatermarkButton() {
        $(document).on('click', '.bulk-watermark-btn', function(e) {
            e.preventDefault();
            
            if (isProcessing) {
                return;
            }
            
            // Check if watermarking is configured
            if (typeof watersnap_ajax === 'undefined' || !watersnap_ajax.enabled) {
                alert(watersnap_ajax ? watersnap_ajax.strings.not_configured : 'Watermarking is not configured. Please check settings.');
                return;
            }
            
            // Get selected attachment IDs from grid view
            const selectedIds = getSelectedAttachmentIds();
            debug('Selected attachment IDs for bulk watermark:', selectedIds);
            
            if (selectedIds.length === 0) {
                alert(watersnap_ajax.strings.select_images);
                return;
            }
            
            const confirmMessage = watersnap_ajax.strings.confirm_bulk.replace('%d', selectedIds.length);
            if (!confirm(confirmMessage)) {
                return;
            }
            
            applyWatermarkToBulk(selectedIds);
        });
    }
    
    /**
     * Get selected attachment IDs from grid view
     */
    function getSelectedAttachmentIds() {
        const selectedIds = [];
        
        // Method 1: Get IDs from selected attachments in grid view
        $('.attachment.selected').each(function() {
            const id = $(this).data('id') || $(this).attr('data-id');
            if (id && selectedIds.indexOf(id) === -1) {
                selectedIds.push(id);
            }
        });
        
        if (selectedIds.length > 0) return selectedIds;
        
        // Method 2: Get from checked checkboxes
        $('.attachments input[type="checkbox"]:checked').each(function() {
            const id = $(this).val();
            if (id && selectedIds.indexOf(id) === -1) {
                selectedIds.push(id);
            }
        });
        
        if (selectedIds.length > 0) return selectedIds;
        
        // Method 3: Get from media selection
        $('input[name="media[]"]:checked').each(function() {
            const id = $(this).val();
            if (id && selectedIds.indexOf(id) === -1) {
                selectedIds.push(id);
            }
        });
        
        if (selectedIds.length > 0) return selectedIds;
        
        // Method 4: Get from WordPress media frame
        if (typeof wp !== 'undefined' && wp.media && wp.media.frame) {
            const selection = wp.media.frame.state().get('selection');
            if (selection && selection.length) {
                selection.each(function(model) {
                    const id = model.get('id');
                    if (id && selectedIds.indexOf(id) === -1) {
                        selectedIds.push(id);
                    }
                });
            }
        }
        
        return selectedIds;
    }

    /**
     * Add bulk watermark action to the bulk actions dropdown
     */
    function addBulkWatermarkAction() {
        debug('Adding bulk watermark action');
        
        const bulkActions = $('#bulk-action-selector-top, #bulk-action-selector-bottom');
        debug('Found bulk action selectors:', bulkActions.length);
        
        if (bulkActions.length && !bulkActions.find('option[value="watermark"]').length) {
            bulkActions.append('<option value="watermark">Apply Watermark</option>');
            debug('Bulk watermark action added successfully');
        } else if (bulkActions.find('option[value="watermark"]').length) {
            debug('Bulk watermark action already exists');
        } else {
            debug('No bulk action selectors found');
        }
    }
    
    /**
     * Add individual watermark buttons to each image row
     */
    function addIndividualWatermarkButtons() {
        debug('Adding individual watermark buttons');
        
        let addedGridButtons = 0;
        let addedListButtons = 0;
        
        // Grid view (upload.php) - Try multiple selectors for different WordPress versions
        const gridSelectors = ['.attachment', '.attachment-preview', '.attachments-browser .attachment'];
        let $gridAttachments = $();
        
        gridSelectors.forEach(function(selector) {
            const $found = $(selector);
            if ($found.length > 0) {
                $gridAttachments = $gridAttachments.add($found);
            }
        });
        
        debug('Found grid attachments:', $gridAttachments.length);
        
        $gridAttachments.each(function() {
            const $attachment = $(this);
            const attachmentId = $attachment.data('id') || $attachment.attr('data-id');
            
            if (!attachmentId || $attachment.find('.watermark-btn').length > 0) {
                return;
            }
            
            // Check if it's an image - try multiple ways to detect images
            const $img = $attachment.find('img');
            const $preview = $attachment.find('.attachment-preview');
            const hasImageClass = $attachment.hasClass('image') || $preview.hasClass('type-image');
            
            if ($img.length === 0 && !hasImageClass) {
                return;
            }
            
            // Add watermark button - try different container approaches
            const $button = $('<button type="button" class="button watermark-btn" data-id="' + attachmentId + '">Add Watermark</button>');
            
            const $container = $attachment.find('.attachment-preview');
            if ($container.length > 0) {
                $container.append($button);
                addedGridButtons++;
            } else {
                $attachment.append($button);
                addedGridButtons++;
            }
        });
        
        // List view - Try multiple selectors for different WordPress versions
        const listSelectors = [
            '.wp-list-table tbody tr',
            '#the-list tr',
            '.media-list-table tbody tr'
        ];
        let $listRows = $();
        
        listSelectors.forEach(function(selector) {
            const $found = $(selector);
            if ($found.length > 0) {
                $listRows = $listRows.add($found);
            }
        });
        
        debug('Found list rows:', $listRows.length);
        
        $listRows.each(function() {
            const $row = $(this);
            
            // Try multiple ways to get attachment ID
            let attachmentId = $row.find('.check-column input[type="checkbox"]').val();
            if (!attachmentId) {
                attachmentId = $row.find('input[name="media[]"]').val();
            }
            if (!attachmentId) {
                attachmentId = $row.attr('id') ? $row.attr('id').replace('post-', '') : null;
            }
            
            if (!attachmentId || $row.find('.watermark-btn').length > 0) {
                return;
            }
            
            // Check if it's an image (has a thumbnail or image class)
            const $thumbnail = $row.find('.media-icon img, .column-icon img');
            const hasImageIcon = $row.find('.media-icon').hasClass('image-icon');
            
            if ($thumbnail.length === 0 && !hasImageIcon) {
                return;
            }
            
            // Add watermark button to the row actions
            const $actions = $row.find('.row-actions');
            if ($actions.length > 0) {
                $actions.append(' | <span class="watermark"><button type="button" class="button-link watermark-btn" data-id="' + attachmentId + '">Add Watermark</button></span>');
                addedListButtons++;
            }
        });
        
        debug('Added watermark buttons - Grid:', addedGridButtons, 'List:', addedListButtons);
        
        if (addedGridButtons === 0 && addedListButtons === 0) {
            debug('No watermark buttons added. DOM structure:', {
                attachments: $('.attachment').length,
                listRows: $('.wp-list-table tbody tr').length,
                bulkActions: $('#bulk-action-selector-top').length
            });
        }
    }
    
    /**
     * Handle bulk action form submission
     */
    function handleBulkActionSubmission() {
        debug('Setting up bulk action form handler');
        
        // Try multiple form selectors
        const formSelectors = ['#posts-filter', '#media-form', '.wp-list-table form'];
        let $form = $();
        
        formSelectors.forEach(function(selector) {
            const $found = $(selector);
            if ($found.length > 0) {
                $form = $form.add($found);
            }
        });
        
        debug('Found forms for bulk actions:', $form.length);
        
        $form.on('submit', function(e) {
            // Get action from both dropdowns
            const actionTop = $('#bulk-action-selector-top').val();
            const actionBottom = $('#bulk-action-selector-bottom').val();
            const action = actionTop || actionBottom;
            
            debug('Form submitted with action:', action);
            
            if (action === 'watermark') {
                e.preventDefault();
                handleBulkWatermark();
            }
        });
        
        // Also handle the doaction button clicks directly
        $('.bulkactions input[type="submit"]').on('click', function(e) {
            const $button = $(this);
            const $container = $button.closest('.bulkactions');
            const action = $container.find('select').val();
            
            debug('Bulk action button clicked:', action);
            
            if (action === 'watermark') {
                e.preventDefault();
                handleBulkWatermark();
            }
        });
    }
    
    /**
     * Handle individual watermark buttons
     */
    function handleIndividualWatermarkButtons() {
        $(document).on('click', '.watermark-btn', function(e) {
            e.preventDefault();
            
            if (isProcessing) {
                return;
            }
            
            // Check if watermarking is configured
            if (typeof watersnap_ajax === 'undefined' || !watersnap_ajax.enabled) {
                alert(watersnap_ajax ? watersnap_ajax.strings.not_configured : 'Watermarking is not configured. Please check settings.');
                return;
            }
            
            const attachmentId = $(this).data('id');
            if (!attachmentId) {
                return;
            }
            
            applyWatermarkToSingle(attachmentId, $(this));
        });
    }
    
    /**
     * Handle bulk watermarking
     */
    function handleBulkWatermark() {
        if (isProcessing) {
            return;
        }
        
        // Check if watermarking is configured
        if (typeof watersnap_ajax === 'undefined' || !watersnap_ajax.enabled) {
            alert(watersnap_ajax ? watersnap_ajax.strings.not_configured : 'Watermarking is not configured. Please check settings.');
            return;
        }
        
        debug('Handling bulk watermark');
        
        const selectedIds = [];
        
        // Try multiple selectors for checkboxes
        const checkboxSelectors = [
            'input[name="media[]"]:checked',
            'input[name="post[]"]:checked',
            '.check-column input[type="checkbox"]:checked'
        ];
        
        checkboxSelectors.forEach(function(selector) {
            $(selector).each(function() {
                const id = $(this).val();
                if (id && selectedIds.indexOf(id) === -1) {
                    selectedIds.push(id);
                }
            });
        });
        
        debug('Selected attachment IDs:', selectedIds);
        
        if (selectedIds.length === 0) {
            alert(watersnap_ajax.strings.select_images);
            return;
        }
        
        const confirmMessage = watersnap_ajax.strings.confirm_bulk.replace('%d', selectedIds.length);
        if (!confirm(confirmMessage)) {
            return;
        }
        
        applyWatermarkToBulk(selectedIds);
    }
    
    /**
     * Apply watermark to a single image
     */
    function applyWatermarkToSingle(attachmentId, $button) {
        isProcessing = true;
        const originalText = $button.text();
        $button.text(watersnap_ajax.strings.processing).prop('disabled', true);
        
        $.ajax({
            url: watersnap_ajax.ajax_url,
            type: 'POST',
            data: {
                action: 'watersnap_apply_watermark',
                attachment_id: attachmentId,
                nonce: watersnap_ajax.nonce
            },
            success: function(response) {
                try {
                    const data = JSON.parse(response);
                    if (data.success) {
                        showNotice(watersnap_ajax.strings.watermark_success, 'success');
                        $button.text('Watermarked').addClass('watermarked');
                    } else {
                        showNotice(data.message || watersnap_ajax.strings.watermark_error, 'error');
                        $button.text(originalText).prop('disabled', false);
                    }
                } catch (e) {
                    showNotice(watersnap_ajax.strings.watermark_error, 'error');
                    $button.text(originalText).prop('disabled', false);
                }
            },
            error: function() {
                showNotice(watersnap_ajax.strings.watermark_error, 'error');
                $button.text(originalText).prop('disabled', false);
            },
            complete: function() {
                isProcessing = false;
            }
        });
    }
    
    /**
     * Apply watermark to multiple images with progress tracking
     */
    function applyWatermarkToBulk(attachmentIds) {
        isProcessing = true;
        
        // Create progress modal
        const $modal = createProgressModal(attachmentIds.length);
        $('body').append($modal);
        
        let processed = 0;
        let successful = 0;
        let failed = 0;
        
        // Process images one by one to avoid server overload
        processNextImage();
        
        function processNextImage() {
            if (processed >= attachmentIds.length) {
                // All done
                completeProcess();
                return;
            }
            
            const attachmentId = attachmentIds[processed];
            updateProgress(processed + 1, attachmentIds.length, $modal);
            
            $.ajax({
                url: watersnap_ajax.ajax_url,
                type: 'POST',
                data: {
                    action: 'watersnap_apply_watermark',
                    attachment_id: attachmentId,
                    nonce: watersnap_ajax.nonce
                },
                success: function(response) {
                    try {
                        const data = JSON.parse(response);
                        if (data.success) {
                            successful++;
                            // Mark button as watermarked
                            $('.watermark-btn[data-id="' + attachmentId + '"]').text('Watermarked').addClass('watermarked');
                        } else {
                            failed++;
                        }
                    } catch (e) {
                        failed++;
                    }
                },
                error: function() {
                    failed++;
                },
                complete: function() {
                    processed++;
                    // Small delay to prevent overwhelming the server
                    setTimeout(processNextImage, 100);
                }
            });
        }
        
        function completeProcess() {
            updateProgressComplete(successful, failed, attachmentIds.length, $modal);
            isProcessing = false;
            
            // Auto-close modal after 3 seconds
            setTimeout(function() {
                $modal.fadeOut(function() {
                    $modal.remove();
                });
            }, 3000);
        }
    }
    
    /**
     * Create progress modal
     */
    function createProgressModal(total) {
        return $(`
            <div class="watersnap-progress-modal">
                <div class="watersnap-progress-content">
                    <h3>Applying Watermarks</h3>
                    <div class="watersnap-progress-bar">
                        <div class="watersnap-progress-fill" style="width: 0%"></div>
                    </div>
                    <div class="watersnap-progress-text">Processing 0 of ${total} images...</div>
                    <div class="watersnap-progress-results" style="display: none;"></div>
                </div>
            </div>
        `);
    }
    
    /**
     * Update progress bar
     */
    function updateProgress(current, total, $modal) {
        const percentage = Math.round((current / total) * 100);
        $modal.find('.watersnap-progress-fill').css('width', percentage + '%');
        $modal.find('.watersnap-progress-text').text(`Processing ${current} of ${total} images...`);
    }
    
    /**
     * Update progress when complete
     */
    function updateProgressComplete(successful, failed, total, $modal) {
        $modal.find('.watersnap-progress-fill').css('width', '100%');
        $modal.find('.watersnap-progress-text').text('Processing complete!');
        
        let resultsHtml = `<strong>Results:</strong><br>`;
        resultsHtml += `✓ Successfully watermarked: ${successful}<br>`;
        if (failed > 0) {
            resultsHtml += `✗ Failed: ${failed}<br>`;
        }
        resultsHtml += `<br><em>This window will close automatically...</em>`;
        
        $modal.find('.watersnap-progress-results').html(resultsHtml).show();
    }
    
    /**
     * Show admin notice
     */
    function showNotice(message, type) {
        const $notice = $(`
            <div class="notice notice-${type} is-dismissible">
                <p>${message}</p>
                <button type="button" class="notice-dismiss">
                    <span class="screen-reader-text">Dismiss this notice.</span>
                </button>
            </div>
        `);
        
        $('.wrap h1').after($notice);
        
        // Handle dismiss button
        $notice.find('.notice-dismiss').on('click', function() {
            $notice.fadeOut(function() {
                $notice.remove();
            });
        });
        
        // Auto-dismiss success notices after 5 seconds
        if (type === 'success') {
            setTimeout(function() {
                $notice.fadeOut(function() {
                    $notice.remove();
                });
            }, 5000);
        }
    }
    
})(jQuery);