/**
 * WaterSnap Media Library Integration
 * Handles watermarking of existing images in the WordPress Media Library
 */

(function($) {
    'use strict';
    
    let isProcessing = false;
    
    // Initialize when DOM is ready
    $(document).ready(function() {
        initializeMediaLibraryWatermark();
    });
    
    /**
     * Initialize the media library watermark functionality
     */
    function initializeMediaLibraryWatermark() {
        // Add bulk action
        addBulkWatermarkAction();
        
        // Add individual watermark buttons
        addIndividualWatermarkButtons();
        
        // Handle bulk action form submission
        handleBulkActionSubmission();
        
        // Handle individual watermark buttons
        handleIndividualWatermarkButtons();
        
        // Re-initialize when view changes (list/grid view)
        $(document).on('click', '.view-switch a', function() {
            setTimeout(function() {
                addIndividualWatermarkButtons();
            }, 500);
        });
        
        // Re-initialize when pagination changes
        $(document).on('click', '.tablenav-pages a', function() {
            setTimeout(function() {
                addIndividualWatermarkButtons();
            }, 500);
        });
    }
    
    /**
     * Add bulk watermark action to the bulk actions dropdown
     */
    function addBulkWatermarkAction() {
        const bulkActions = $('#bulk-action-selector-top, #bulk-action-selector-bottom');
        if (bulkActions.length && !bulkActions.find('option[value="watermark"]').length) {
            bulkActions.append('<option value="watermark">Apply Watermark</option>');
        }
    }
    
    /**
     * Add individual watermark buttons to each image row
     */
    function addIndividualWatermarkButtons() {
        // Grid view (upload.php)
        $('.attachment').each(function() {
            const $attachment = $(this);
            const attachmentId = $attachment.data('id');
            
            if (!attachmentId || $attachment.find('.watermark-btn').length > 0) {
                return;
            }
            
            // Check if it's an image
            const $img = $attachment.find('img');
            if ($img.length === 0) {
                return;
            }
            
            // Add watermark button
            const $button = $('<button type="button" class="button watermark-btn" data-id="' + attachmentId + '">Add Watermark</button>');
            $attachment.find('.attachment-preview').append($button);
        });
        
        // List view
        $('.wp-list-table tbody tr').each(function() {
            const $row = $(this);
            const attachmentId = $row.find('.check-column input[type="checkbox"]').val();
            
            if (!attachmentId || $row.find('.watermark-btn').length > 0) {
                return;
            }
            
            // Check if it's an image (has a thumbnail)
            const $thumbnail = $row.find('.media-icon img');
            if ($thumbnail.length === 0) {
                return;
            }
            
            // Add watermark button to the row actions
            const $actions = $row.find('.row-actions');
            if ($actions.length > 0) {
                $actions.append(' | <span class="watermark"><button type="button" class="button-link watermark-btn" data-id="' + attachmentId + '">Add Watermark</button></span>');
            }
        });
    }
    
    /**
     * Handle bulk action form submission
     */
    function handleBulkActionSubmission() {
        $('#posts-filter').on('submit', function(e) {
            const action = $('#bulk-action-selector-top').val() || $('#bulk-action-selector-bottom').val();
            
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
        
        const selectedIds = [];
        $('input[name="media[]"]:checked').each(function() {
            selectedIds.push($(this).val());
        });
        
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