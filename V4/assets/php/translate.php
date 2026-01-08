<?php

error_reporting(E_ERROR | E_PARSE);
session_start();

function translate($key) {
    $lang = substr($_SERVER['HTTP_ACCEPT_LANGUAGE'], 0, 2);

    if (
        $lang == 'en' ||
        (
            isset($_SESSION['language']) &&
            !empty($_SESSION['language']) &&
            $_SESSION['language'] == 'en'
        )
    ) {

        switch ($key) {

            // HEADER
            case 'header_links_about': return 'Presentation';
            case 'header_links_projects': return 'My projects';
            case 'header_links_networks': return 'My networks';

            // MAIN
            case 'main_about_title': return 'Let me introduce myself...';
            case 'main_about_card_desc_text_1': return 'Hey 👋, i\'m PenTaist 😃';
            case 'main_about_card_desc_text_2': return '👶 Passionate about the digital world for over 10 years';
            case 'main_about_card_desc_text_3': return '🌐 Specializing in systems and networks';
            case 'main_about_card_desc_text_4': return '👨‍💻 Developer in his spare time (HTML, CSS, JS, Python)';
            case 'main_about_card_desc_text_5': return '👔 Alternating as a AdminSys in the infra / cyber department of a small French start-up';
            case 'main_about_card_desc_text_6': return '🎓 Currently enrolled in a BTS SIO program with a SISR option';
            case 'main_about_card_desc_text_7': return '🤑 Offers its digital services as needed and on demand 😉';
            case 'main_about_card_desc_text_8': return '⛓️‍💥 Supporters of the open source and free technologies world';

            case 'main_projects_title': return 'I contributed to...';
            case 'main_projects_list_no_projects': return 'No projects at the moment';
            case 'main_projects_list_row_active': return 'ACTIVE';
            case 'main_projects_list_row_inactive': return 'INACTIVE';
            case 'main_projects_filter_all': return 'ALL';

            case 'main_networks_title': return 'You can find me on...';

            // FOOTER
            case 'footer_copyright': return '©PenTaist All rights reserved';

        }
    } else {
        switch ($key) {

            // HEADER
            case 'header_links_about': return 'Présentation';
            case 'header_links_projects': return 'Mes projets';
            case 'header_links_networks': return 'Mes réseaux';

            // MAIN
            case 'main_about_title': return 'Je me présente...';

            case 'main_about_card_desc_text_1': return 'Salut 👋, moi c\'est PenTaist 😃';
            case 'main_about_card_desc_text_2': return '👶 Passionné par le monde du numérique depuis plus de 10 ans';
            case 'main_about_card_desc_text_3': return '🌐 Spécialisé dans les systèmes et réseaux';
            case 'main_about_card_desc_text_4': return '👨‍💻 Développeur à ses heures perdues (HTML, CSS, JS, Python)';
            case 'main_about_card_desc_text_5': return '👔 Alternant comme AdminSys dans le pôle infra / cyber d\'une petite start-up française';
            case 'main_about_card_desc_text_6': return '🎓 Actuellement en formation dans un BTS SIO option SISR';
            case 'main_about_card_desc_text_7': return '🤑 Propose ses services numériques au besoin et à la demande 😉';
            case 'main_about_card_desc_text_8': return '⛓️‍💥 Partisans du monde de l\'opensource et des technologies libres';

            case 'main_projects_title': return 'J\'ai contribué à...';
            case 'main_projects_list_no_projects': return 'Aucun projet pour le moment';
            case 'main_projects_list_row_active': return 'ACTIF';
            case 'main_projects_list_row_inactive': return 'INACTIF';
            case 'main_projects_filter_all': return 'TOUT';

            case 'main_networks_title': return 'Vous pouvez me retrouver sur...';

            // FOOTER
            case 'footer_copyright': return '©PenTaist Tout droits réservés';

        }
    }
}