const all_elem = document.getElementById('filter_all');
const active_elem = document.getElementById('filter_active');
const inactive_elem = document.getElementById('filter_inactive');

function filter(id) {
    all_elem.classList.remove('current');
    active_elem.classList.remove('current');
    inactive_elem.classList.remove('current');

    document.getElementById(id).classList.add('current');
}