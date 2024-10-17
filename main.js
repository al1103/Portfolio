// Chuyển hướng khi mở DevTools
(function() {
    // Kiểm tra và chuyển hướng khi DevTools mở
    function checkDevTools() {
        const threshold = 160;
        const widthThreshold = window.outerWidth - window.innerWidth > threshold;
        const heightThreshold = window.outerHeight - window.innerHeight > threshold;
        if (widthThreshold || heightThreshold) {
            redirect();
        }
    }

    // Hàm chuyển hướng
    function redirect() {
        window.location.href = "https://www.facebook.com";
    }

    // Kiểm tra DevTools thường xuyên
    setInterval(checkDevTools, 1000);

    // Vô hiệu hóa phím tắt
    window.addEventListener('keydown', function(e) {
        // Chặn tất cả các phím tắt sử dụng Ctrl
        if (e.ctrlKey) {
            e.preventDefault();
            redirect();
            return false;
        }
        
        // Chặn các phím tắt cụ thể
        if (e.keyCode == 123) { // F12
            redirect();
            return false;
        }
        if (e.shiftKey && e.keyCode == 'I'.charCodeAt(0)) { // Shift+I
            redirect();
            return false;
        }
        if (e.shiftKey && e.keyCode == 'C'.charCodeAt(0)) { // Shift+C
            redirect();
            return false;
        }
        if (e.shiftKey && e.keyCode == 'J'.charCodeAt(0)) { // Shift+J
            redirect();
            return false;
        }
    }, true);

    // Vô hiệu hóa chuột phải
    document.addEventListener('contextmenu', function(e) {
        e.preventDefault();
        redirect();
    });

    // Thêm sự kiện resize để kiểm tra khi cửa sổ thay đổi kích thước
    window.addEventListener('resize', checkDevTools);
})();
