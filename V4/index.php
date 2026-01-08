<!DOCTYPE html>
<html lang="fr" data-theme="dark">
<head>
  <!-- HTML -->
  <html lang="fr">
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>PenTaist</title>

  <!-- PHP -->
  <?php

    require __DIR__ . '/assets/php/translate.php';
    require __DIR__ . '/assets/php/db.php';

  ?>

  <!-- STYLE -->
  <link rel="stylesheet" href="/assets/css/style.css">
  <link rel="stylesheet" href="/assets/css/header.css">
  <link rel="stylesheet" href="/assets/css/main.css">
  <link rel="stylesheet" href="/assets/css/footer.css">

  <!-- JS -->
  <script src="https://ajax.googleapis.com/ajax/libs/jquery/3.7.1/jquery.min.js"></script>
  <script src="/assets/js/theme.js"></script>

  <!-- SEO -->
  <meta name="description" content="Site internet de PenTaist">
  <meta name="keywords" content="PenTaist, informatique, systèmes d'exploitation, réseaux, cybersécurité, données, cloud computing, intelligence artificielle, automatisation, virtualisation, infrastructures, internet des objets, programmation, algorithmique, code source, framework, API, front-end, back-end, DevOps, base de données, développement web, tests unitaires, versioning, exploitation de vulnérabilités, sécurité offensive, ingénierie sociale, cryptanalyse, reverse engineering, malware, rootkit, exploit, cyberattaque, éthique du hacking, simulation d'attaque, reconnaissance, phishing ciblé, intrusion physique, escalade de privilèges, post-exploitation, détection, évasion, rapport d'évaluation, test de pénétration, analyse de vulnérabilités, reconnaissance réseau, exploitation, Metasploit, rapport de test, OWASP, scripts de test, applications web, Nmap, gameplay, game design, moteur graphique, intelligence artificielle de jeu, multijoueur, réalité virtuelle, esport, level design, game development, pixel art">
  <meta property="og:title" content="PenTaist">
  <meta property="og:type" content="website">
  <meta property="og:url" content="https://www.pentaist.fr">
  <meta property="og:image" content="https://www.pentaist.fr/src/favicon/favicon.ico">
  <meta property="og:site_name" content="PenTaist">

  <!-- FAVICON -->
  <link rel="icon" type="image/png" href="/img/favicon/favicon-96x96.png" sizes="96x96" />
  <link rel="icon" type="image/svg+xml" href="/img/favicon/favicon.svg" />
  <link rel="shortcut icon" href="/img/favicon/favicon.ico" />
  <link rel="apple-touch-icon" sizes="180x180" href="/img/favicon/apple-touch-icon.png" />
  <meta name="apple-mobile-web-app-title" content="PenTaist" />
  <link rel="manifest" href="/img/favicon/site.webmanifest" />
</head>
<body>
  <header>
    <div class="logo">
      <img class="pp" src="img/pentaist-pp.png" alt="pentaist-pp">
      <p class="name">PenTaist</p>
    </div>
    <div class="links">
      <a href="#about" class="about"><?php echo translate('header_links_about'); ?></a>
      <a href="#projects" class="projects"><?php echo translate('header_links_projects'); ?></a>
      <a href="#networks" class="networks"><?php echo translate('header_links_networks'); ?></a>
    </div>
    <form class="settings" method="POST" action="">
      <button class="theme" type="button" data-theme-toggle></button>
      <?php

        if (
          isset($_SESSION['language']) &&
          !empty($_SESSION['language'])
        ) {
          if ($_SESSION['language'] == 'en') {
            echo '<button class="language" type="submit" name="lang-fr"><img src="https://flagsapi.com/FR/shiny/64.png"></button>';
          } else {
            echo '<button class="language" type="submit" name="lang-en"><img src="https://flagsapi.com/GB/shiny/64.png"></button>';
          }
        } else {
          echo '<button class="language" type="submit" name="lang-en"><img src="https://flagsapi.com/GB/shiny/64.png"></button>';
        }

        if (isset($_POST['lang-fr'])) {
          $_SESSION['language'] = 'fr';
          echo '<script> window.location.href = window.location.href; </script>';
        }

        if (isset($_POST['lang-en'])) {
          $_SESSION['language'] = 'en';
          echo '<script> window.location.href = window.location.href; </script>';
        }

      ?>
    </form>
  </header>
  <main>
    <div class="about" id="about">
      <h1 class="title"><?php echo translate('main_about_title'); ?></h1>
      <div class="card">
        <img src="/img/pentaist-pp.png" alt="pentaist-pp" class="pp">
        <div class="desc">
          <p class="text-1"><?php echo translate('main_about_card_desc_text_1'); ?></p>
          <p class="text-2"><?php echo translate('main_about_card_desc_text_2'); ?></p>
          <p class="text-3"><?php echo translate('main_about_card_desc_text_3'); ?></p>
          <p class="text-4"><?php echo translate('main_about_card_desc_text_4'); ?></p>
          <p class="text-5"><?php echo translate('main_about_card_desc_text_5'); ?></p>
          <p class="text-6"><?php echo translate('main_about_card_desc_text_6'); ?></p>
          <p class="text-7"><?php echo translate('main_about_card_desc_text_7'); ?></p>
          <p class="text-8"><?php echo translate('main_about_card_desc_text_8'); ?></p>
        </div>
      </div>
    </div>
    <div class="projects" id="projects">
      <h1 class="title"><?php echo translate('main_projects_title'); ?></h1>
      <form class="filter" action="" method="get">
        <button class="all" id="filter_all" type="submit" name="filter" value="all" onclick="filter('filter_all');"><?php echo translate('main_projects_filter_all'); ?></button>
        <button class="active" id="filter_active" type="submit" name="filter" value="active" onclick="filter('filter_active');"><?php echo translate('main_projects_list_row_active'); ?></button>
        <button class="inactive" id="filter_inactive" type="submit" name="filter" value="inactive" onclick="filter('filter_inactive');"><?php echo translate('main_projects_list_row_inactive'); ?></button>
      </form>
      <script src="/assets/js/filter.js"></script>
      <div class="list">
        <?php

          if (
            isset($_GET['filter']) &&
            !empty($_GET['filter'])
          ) {
            echo 'test 1';
            if ($_GET['filter'] == 'active') {
              $sql = 'SELECT * FROM projects WHERE active = 1';
              echo '<script> filter(\'filter_active\'); </script>';
            } elseif ($_GET['filter'] == 'inactive') {
              $sql = 'SELECT * FROM projects WHERE active = 0';
              echo '<script> filter(\'filter_inactive\'); </script>';
            } else {
              $sql = 'SELECT * FROM projects';
              echo '<script> filter(\'filter_all\'); </script>';
            }
          } else {
            $sql = 'SELECT * FROM projects';
            echo '<script> filter(\'filter_all\'); </script>';
          }

          $req = $db->query($sql);

          $results = $req->fetchAll(PDO::FETCH_ASSOC);

          if ($results) {
            foreach ($results as $row) {
              $project_name = $row['name'];
              $project_color = $row['color'];
              $project_image = $row['image'];
              $project_link = $row['link'];
              $project_active = $row['active'];

              if ($project_active) {
                $tag = '<span class="tag active">'.translate('main_projects_list_row_active').'</span>';
              } else {
                $tag = '<span class="tag inactive">'.translate('main_projects_list_row_inactive').'</span>';
              }

              echo '
                <a class="row" href="'.$project_link.'" target="_blank" style="background-color: '.$project_color.';">
                    <img class="image" src="'.$project_image.'" alt="project-image">
                    <p class="name">'.$project_name.'</p>
                    '.$tag.'
                </a>
              ';
            }
          } else {
            echo '<p class="no-projects">'.translate('main_projects_list_no_projects').'</p>';
          }

        ?>
      </div>
    </div>
    <div class="networks" id="networks">
      <h1 class="title"><?php echo translate('main_networks_title'); ?></h1>
      <div class="list">
        <?php

          $sql = 'SELECT * FROM networks';
          $req = $db->query($sql);

          $results = $req->fetchAll(PDO::FETCH_ASSOC);

          if ($results) {
            foreach ($results as $row) {
              $network_name = $row['name'];
              $network_link = $row['link'];
              $network_color = $row['color'];
              $network_image = $row['image'];

              echo '
                <a class="row" href="'.$network_link.'" target="_blank" style="background-color: '.$network_color.';">
                  <img src="data:image/png;base64,'.$network_image.'" alt="'.$network_name.'">
                </a>
              ';
            }
          }

        ?>
      </div>
    </div>
  </main>
  <footer>
    <p><?php echo translate('footer_copyright'); ?></p>
  </footer>
</body>
</html>